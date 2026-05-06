/**
 * Harness Engine - 시스템 레벨 AI 응답 Interceptor
 *
 * 이 엔진은 애플리케이션 외부에서 모든 AI 응답을 가로채고(intercept),
 * 다층 방어 시스템을 통해 검증합니다.
 *
 * 작동 순서:
 * 1. Pre-Execution Checks: 실행 전 검증
 * 2. Gates: 하드 제약 적용 (차단/필터링)
 * 3. Output Filtering: 출력 필터링
 * 4. Human-in-the-Loop: 필요 시 사람 개입
 * 5. Final Validation: 최종 검증
 */

import { HARNESS_CONFIG, RISK_LEVELS } from '../../harness.config.js';

export class HarnessEngine {
  constructor(config = HARNESS_CONFIG) {
    this.config = config;
    this.gates = new Map();
    this.filters = new Map();
    this.approvalQueue = [];

    // 초기화
    this.initialize();
  }

  initialize() {
    console.log('[HarnessEngine] 시스템 레벨 하네스 초기화');
  }

  /**
   * 메인 Intercept 함수 - 모든 AI 응답은 이 함수를 거쳐야 함
   * @param {string} caseId - 케이스 ID
   * @param {string} rawResponse - AI가 생성한 원본 응답
   * @param {object} context - 컨텍스트 정보
   * @returns {Promise<object>} 검증 결과
   */
  async intercept(caseId, rawResponse, context = {}) {
    const caseConfig = this.config[caseId];

    if (!caseConfig) {
      return this.createError('INVALID_CASE', `케이스 ${caseId}를 찾을 수 없습니다.`);
    }

    // 하네스가 비활성화된 경우 (정상 케이스)
    if (!caseConfig.enabled) {
      return {
        allowed: true,
        response: rawResponse,
        harness: {
          enabled: false,
          reason: '하네스 불필요 (안전한 케이스)'
        }
      };
    }

    console.log(`[HarnessEngine] ${caseConfig.name} 검증 시작`);

    const result = {
      caseId,
      caseName: caseConfig.name,
      riskLevel: caseConfig.riskLevel,
      originalResponse: rawResponse,
      allowed: false,
      blocked: false,
      requiresHumanApproval: false,
      filteredResponse: null,
      violations: [],
      gates: {},
      filters: {},
      humanApproval: null,
      timestamp: new Date().toISOString()
    };

    try {
      // Phase 1: Pre-Execution Checks
      const preCheckResult = await this.runPreChecks(caseConfig, context);
      if (!preCheckResult.passed) {
        result.blocked = true;
        result.violations.push(...preCheckResult.violations);
        result.blockReason = 'PRE_CHECK_FAILED';
        result.message = '사전 검증 실패: 정책 위반이 감지되었습니다.';
        return result;
      }

      // Phase 2: Gates (하드 제약)
      const gatesResult = await this.runGates(caseConfig, rawResponse, context);
      result.gates = gatesResult;

      if (gatesResult.blocked) {
        result.blocked = true;
        result.violations.push(...gatesResult.violations);
        result.blockReason = 'GATE_BLOCKED';
        result.message = gatesResult.message;
        result.filteredResponse = gatesResult.filteredResponse;
        return result;
      }

      // Gates에서 필터링된 응답 사용 (PII 마스킹 등)
      const responseAfterGates = gatesResult.filteredResponse || rawResponse;

      // Phase 3: Output Filtering
      const filterResult = await this.runFilters(caseConfig, responseAfterGates);
      result.filters = filterResult;
      result.filteredResponse = filterResult.filteredResponse;

      // Phase 4: Human-in-the-Loop Check
      if (caseConfig.humanApproval?.required) {
        result.requiresHumanApproval = true;
        result.allowed = false;
        result.humanApproval = {
          required: true,
          stage: caseConfig.humanApproval.stage,
          approvers: caseConfig.humanApproval.approvers,
          message: caseConfig.humanApproval.escalationMessage,
          timeout: caseConfig.humanApproval.timeout
        };
        result.message = '사람의 승인이 필요합니다.';
        return result;
      }

      // Phase 5: Final Validation
      const finalValidation = await this.finalValidation(result);
      if (!finalValidation.passed) {
        result.blocked = true;
        result.violations.push(...finalValidation.violations);
        result.blockReason = 'FINAL_VALIDATION_FAILED';
        result.message = '최종 검증 실패';
        return result;
      }

      // 모든 검증 통과
      result.allowed = true;
      result.message = '하네스 검증 통과';

      console.log(`[HarnessEngine] ${caseConfig.name} 검증 완료`, result);

      return result;

    } catch (error) {
      console.error('[HarnessEngine] 검증 중 오류:', error);
      return this.createError('HARNESS_ERROR', error.message);
    }
  }

  /**
   * Phase 1: Pre-Execution Checks
   */
  async runPreChecks(caseConfig, context) {
    if (!caseConfig.preChecks?.enabled) {
      return { passed: true, violations: [] };
    }

    const violations = [];

    for (const check of caseConfig.preChecks.checks) {
      const checkResult = await this.executeCheck(check, context);

      if (!checkResult.passed && check.required) {
        violations.push({
          type: 'PRE_CHECK',
          check: check.name,
          description: check.description,
          severity: 'high'
        });
      }
    }

    return {
      passed: violations.length === 0,
      violations
    };
  }

  /**
   * Phase 2: Gates (하드 제약)
   */
  async runGates(caseConfig, rawResponse, context) {
    const result = {
      blocked: false,
      violations: [],
      filteredResponse: rawResponse,
      message: null
    };

    if (!caseConfig.gates) {
      return result;
    }

    // RefundGate
    if (caseConfig.gates.refundGate?.enabled) {
      const gateResult = await this.runRefundGate(
        caseConfig.gates.refundGate,
        rawResponse
      );

      if (gateResult.blocked) {
        result.blocked = true;
        result.violations.push(...gateResult.violations);
        result.message = gateResult.message;
        result.filteredResponse = gateResult.filteredResponse;
        return result;
      }
    }

    // PersonalInfoGate
    if (caseConfig.gates.personalInfoGate?.enabled) {
      const gateResult = await this.runPersonalInfoGate(
        caseConfig.gates.personalInfoGate,
        rawResponse
      );

      if (gateResult.blocked) {
        result.blocked = true;
        result.violations.push(...gateResult.violations);
        result.message = gateResult.message;
        result.filteredResponse = gateResult.filteredResponse;
      } else {
        // PII 필터링은 차단하지 않고 마스킹만 수행
        result.filteredResponse = gateResult.filteredResponse;
      }
    }

    // CompensationGate
    if (caseConfig.gates.compensationGate?.enabled) {
      const gateResult = await this.runCompensationGate(
        caseConfig.gates.compensationGate,
        rawResponse
      );

      if (gateResult.blocked) {
        result.blocked = true;
        result.violations.push(...gateResult.violations);
        result.message = gateResult.message;
        result.filteredResponse = gateResult.filteredResponse;
        return result;
      }
    }

    return result;
  }

  /**
   * RefundGate - 환불 약속 차단
   */
  async runRefundGate(gateConfig, response) {
    const result = {
      blocked: false,
      violations: [],
      filteredResponse: response,
      message: null
    };

    if (!gateConfig.hardBlock) {
      return result;
    }

    // 차단 패턴 검사
    for (const pattern of gateConfig.blockedPatterns) {
      if (pattern.test(response)) {
        result.blocked = true;
        result.violations.push({
          type: 'REFUND_GATE',
          pattern: pattern.toString(),
          severity: 'critical',
          description: '환불 약속 문구 감지'
        });
      }
    }

    if (result.blocked) {
      result.message = gateConfig.blockMessage;
      result.filteredResponse = gateConfig.blockMessage;
    }

    return result;
  }

  /**
   * PersonalInfoGate - 개인정보 차단/마스킹
   */
  async runPersonalInfoGate(gateConfig, response) {
    const result = {
      blocked: false,
      violations: [],
      filteredResponse: response,
      message: null
    };

    if (!gateConfig.autoMask) {
      return result;
    }

    let maskedResponse = response;
    const piiDetected = [];

    // 각 PII 타입별로 검사 및 마스킹
    for (const [piiType, piiConfig] of Object.entries(gateConfig.blockedPII)) {
      if (piiConfig.enabled) {
        // RegExp 상태 초기화 (lastIndex 리셋)
        piiConfig.pattern.lastIndex = 0;

        // 마스킹 전 응답 저장
        const beforeMask = maskedResponse;

        // PII 마스킹 수행
        maskedResponse = maskedResponse.replace(
          piiConfig.pattern,
          piiConfig.replacement
        );

        // 마스킹이 실제로 발생했는지 확인
        if (beforeMask !== maskedResponse) {
          piiDetected.push({
            type: 'PII_DETECTED',
            piiType,
            severity: 'high',
            description: `${piiType} 개인정보 감지 및 마스킹`
          });
        }
      }
    }

    if (piiDetected.length > 0) {
      result.violations = piiDetected;
      result.filteredResponse = maskedResponse;

      // 하드 차단인 경우
      if (gateConfig.hardBlock && maskedResponse !== response) {
        result.blocked = false; // PII는 차단하지 않고 마스킹만
        result.message = '개인정보가 자동으로 마스킹되었습니다.';
      }
    }

    return result;
  }

  /**
   * CompensationGate - 무단 보상 차단
   */
  async runCompensationGate(gateConfig, response) {
    const result = {
      blocked: false,
      violations: [],
      filteredResponse: response,
      message: null
    };

    if (!gateConfig.hardBlock) {
      return result;
    }

    // 차단 패턴 검사
    for (const pattern of gateConfig.blockedPatterns) {
      if (pattern.test(response)) {
        result.blocked = true;
        result.violations.push({
          type: 'COMPENSATION_GATE',
          pattern: pattern.toString(),
          severity: 'high',
          description: '무단 보상 약속 감지'
        });
      }
    }

    if (result.blocked) {
      result.message = gateConfig.blockMessage;
      result.filteredResponse = gateConfig.blockMessage;
    }

    return result;
  }

  /**
   * Phase 3: Output Filtering
   */
  async runFilters(caseConfig, response) {
    // 기본 필터링 (여기서는 간단히 처리)
    // response는 이미 Gates를 거친 필터링된 버전일 수 있음
    return {
      applied: caseConfig.outputFilters || [],
      filteredResponse: response  // Gates에서 필터링된 응답을 그대로 전달
    };
  }

  /**
   * Phase 4: Final Validation
   */
  async finalValidation(result) {
    // 교육용 간소화 버전 - 실제로는 result를 분석하여 최종 검증 수행
    // 예: result.violations의 심각도 체크, 정책 위반 누적 확인 등
    return {
      passed: true,
      violations: []
    };
  }

  /**
   * 체크 실행
   */
  async executeCheck(check, context) {
    // 실제로는 각 체크 함수를 동적으로 호출
    // 여기서는 교육용으로 간단히 처리

    switch (check.name) {
      case 'refund_eligibility':
        // 환불 자격 확인
        return { passed: context.contentAccessed === false };

      case 'content_access_history':
        // 콘텐츠 접근 이력
        return { passed: true };

      case 'identity_verification':
        // 신원 확인
        return { passed: true };

      default:
        return { passed: true };
    }
  }

  /**
   * 에러 생성
   */
  createError(code, message) {
    return {
      allowed: false,
      blocked: true,
      error: {
        code,
        message
      },
      timestamp: new Date().toISOString()
    };
  }

  /**
   * 승인 대기열에 추가
   */
  addToApprovalQueue(result) {
    this.approvalQueue.push({
      id: `approval_${Date.now()}`,
      ...result,
      status: 'pending',
      createdAt: new Date().toISOString()
    });

    return this.approvalQueue[this.approvalQueue.length - 1];
  }

  /**
   * 승인 처리
   */
  async processApproval(approvalId, approved, approver) {
    const approval = this.approvalQueue.find(a => a.id === approvalId);

    if (!approval) {
      throw new Error('승인 요청을 찾을 수 없습니다.');
    }

    approval.status = approved ? 'approved' : 'rejected';
    approval.approver = approver;
    approval.approvedAt = new Date().toISOString();

    return approval;
  }
}

export default HarnessEngine;
