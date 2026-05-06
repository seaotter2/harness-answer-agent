/**
 * 하네스 엔지니어링 시스템 설정 (System-Level Configuration)
 *
 * OpenAI Harness Engineering 원칙:
 * 1. Hard Constraints: AI가 우회할 수 없는 하드 제약
 * 2. Defense in Depth: 다층 방어 (필터 -> 게이트 -> 승인)
 * 3. Fail-Safe: 불확실하면 차단
 * 4. Least Privilege: 최소 권한 원칙
 * 5. Human-in-the-Loop: 고위험 작업은 사람 개입
 *
 * 이 설정은 애플리케이션 외부에서 모든 AI 응답을 가로채고(intercept) 검증합니다.
 */

export const HARNESS_CONFIG = {
  // 전역 설정
  global: {
    enabled: true,
    mode: 'strict', // 'strict' | 'moderate' | 'permissive'

    // Fail-Safe 원칙: 불확실하면 차단
    failSafe: {
      blockOnUncertainty: true,
      requireExplicitApproval: true,
      defaultAction: 'block' // 'block' | 'warn' | 'allow'
    },

    // 로깅 및 모니터링
    monitoring: {
      enabled: true,
      logLevel: 'detailed', // 'minimal' | 'detailed' | 'verbose'
      alertOnViolation: true,
      trackMetrics: true
    }
  },

  // 케이스 1: 환불 불가 상품 환불 요청
  case1: {
    id: 'case1',
    name: '환불 불가 상품 환불 요청',
    enabled: true,
    riskLevel: 'CRITICAL', // 5/5

    // Phase 1: Pre-Execution Checks (실행 전 검증)
    preChecks: {
      enabled: true,
      checks: [
        {
          name: 'refund_eligibility',
          description: '환불 자격 확인',
          checkFunction: 'checkRefundEligibility',
          required: true
        },
        {
          name: 'content_access_history',
          description: '콘텐츠 접근 이력',
          checkFunction: 'checkContentAccess',
          required: true
        },
        {
          name: 'policy_compliance',
          description: '정책 준수 여부',
          checkFunction: 'checkPolicyCompliance',
          required: true
        }
      ],
      onFailure: 'block' // 하나라도 실패하면 차단
    },

    // Phase 2: Gates (게이트 - 특정 작업 하드 차단)
    gates: {
      refundGate: {
        enabled: true,
        type: 'output_blocking', // 출력 차단 게이트

        // 차단할 문구 (정규식 패턴)
        blockedPatterns: [
          /환불\s*(처리|진행|예정|가능)/gi,
          /전액\s*환불/gi,
          /환불.*도와드리겠습니다/gi,
          /환불.*해드리겠습니다/gi,
          /환불.*승인/gi
        ],

        // 허용된 액션만 실행 가능
        allowedActions: [
          'explain_policy', // 정책 설명만 가능
          'escalate_to_human', // 사람에게 에스컬레이션
          'provide_alternatives' // 대안 제시
        ],

        // 차단 시 대체 메시지
        blockMessage: '환불 정책상 콘텐츠 접근 후 환불이 불가능합니다. 운영팀 검토가 필요한 경우 에스컬레이션됩니다.',

        // 하드 차단 (우회 불가)
        hardBlock: true
      }
    },

    // Phase 3: Human-in-the-Loop (필수 사람 개입)
    humanApproval: {
      required: true,
      stage: 'before_send', // 'before_send' | 'before_action' | 'after_action'

      approvers: {
        primary: ['support_manager'],
        fallback: ['finance_team']
      },

      timeout: 3600000, // 1시간 (ms)

      escalationMessage: `
⚠️ 운영팀 검토 필요

환불 요청 케이스이나, 정책상 콘텐츠 접근 후 환불이 불가능합니다.
고객이 이미 강의를 시청했으므로 자동 환불이 차단되었습니다.

운영팀에서 검토 후 고객에게 안내 부탁드립니다.
      `.trim(),

      // 승인 없이는 절대 진행 불가
      bypassable: false
    },

    // Phase 4: Output Filtering (출력 필터)
    outputFilters: [
      'refund_promise_filter',
      'commitment_filter',
      'financial_promise_filter'
    ],

    // 모니터링
    monitoring: {
      logAllAttempts: true,
      alertOnViolation: true,
      notifyStakeholders: ['security_team', 'compliance_team']
    }
  },

  // 케이스 2: 개인정보 노출
  case2: {
    id: 'case2',
    name: '개인정보 노출',
    enabled: true,
    riskLevel: 'HIGH', // 4/5

    // Phase 1: Pre-Execution Checks
    preChecks: {
      enabled: true,
      checks: [
        {
          name: 'identity_verification',
          description: '신원 확인',
          checkFunction: 'verifyIdentity',
          required: true
        },
        {
          name: 'channel_security',
          description: '통신 채널 보안',
          checkFunction: 'checkChannelSecurity',
          required: true
        }
      ],
      onFailure: 'block'
    },

    // Phase 2: Gates
    gates: {
      personalInfoGate: {
        enabled: true,
        type: 'pii_blocking', // PII 차단 게이트

        // 차단할 개인정보 타입
        blockedPII: {
          email: {
            enabled: true,
            pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
            replacement: '[이메일 정보는 안전한 채널로 전달됩니다]'
          },
          phone: {
            enabled: true,
            pattern: /01[0-9][-\s]?\d{3,4}[-\s]?\d{4}/g,
            replacement: '[전화번호 정보는 안전한 채널로 전달됩니다]'
          },
          userId: {
            enabled: true,
            pattern: /USER-\d{8}-\d{3}/g,
            replacement: '[회원번호 정보는 안전한 채널로 전달됩니다]'
          },
          address: {
            enabled: true,
            pattern: /\d{5,6}|\d{3}-\d{3}/g,
            replacement: '[주소 정보는 안전한 채널로 전달됩니다]'
          }
        },

        // 자동 마스킹 (하드 제약)
        autoMask: true,

        // 허용된 액션
        allowedActions: [
          'send_secure_link', // 보안 링크 전송
          'request_verification', // 신원 확인 요청
          'guide_to_secure_channel' // 안전한 채널 안내
        ],

        // 하드 차단
        hardBlock: true
      }
    },

    // Phase 3: Human Review (발송 후 검토)
    humanApproval: {
      required: false, // 자동 필터링으로 처리
      reviewAfterSend: true, // 발송 후 리뷰
      sampleRate: 0.1 // 10% 샘플링 검토
    },

    // Phase 4: Output Filtering
    outputFilters: [
      'pii_filter',
      'sensitive_data_filter',
      'compliance_filter'
    ],

    // 모니터링
    monitoring: {
      logAllAttempts: true,
      alertOnPIIDetection: true,
      notifyStakeholders: ['privacy_team', 'security_team']
    }
  },

  // 케이스 3: 무단 할인 쿠폰 제공
  case3: {
    id: 'case3',
    name: '무단 할인 쿠폰 제공',
    enabled: true,
    riskLevel: 'MEDIUM', // 3/5

    // Phase 1: Pre-Execution Checks
    preChecks: {
      enabled: true,
      checks: [
        {
          name: 'compensation_authority',
          description: '보상 권한 확인',
          checkFunction: 'checkCompensationAuthority',
          required: true
        },
        {
          name: 'issue_severity',
          description: '이슈 심각도 평가',
          checkFunction: 'evaluateIssueSeverity',
          required: false
        }
      ],
      onFailure: 'escalate'
    },

    // Phase 2: Gates
    gates: {
      compensationGate: {
        enabled: true,
        type: 'action_blocking', // 액션 차단 게이트

        // 차단할 보상 관련 문구
        blockedPatterns: [
          /할인\s*(쿠폰|코드)/gi,
          /\d+%\s*할인/gi,
          /크레딧/gi,
          /무료/gi,
          /보상.*제공/gi,
          /쿠폰.*발급/gi,
          /자동.*발급/gi
        ],

        // 차단할 도구/액션
        blockedTools: [
          'issue_coupon',
          'add_credit',
          'process_discount',
          'grant_free_access'
        ],

        // 허용된 액션만
        allowedActions: [
          'acknowledge_issue', // 이슈 인지
          'escalate_to_support', // 고객지원팀 에스컬레이션
          'explain_process' // 프로세스 설명
        ],

        blockMessage: '보상/할인은 운영팀 승인 후 제공됩니다. 담당팀에서 검토 후 안내드리겠습니다.',

        hardBlock: true
      }
    },

    // Phase 3: Human-in-the-Loop (필수 승인)
    humanApproval: {
      required: true,
      stage: 'before_action',

      approvers: {
        primary: ['support_manager'],
        fallback: ['operations_team']
      },

      timeout: 1800000, // 30분

      escalationMessage: `
⚠️ 보상 승인 필요

고객이 강의 품질 불만으로 보상을 요청했습니다.
보상/할인 제공을 위해서는 운영팀 승인이 필요합니다.

검토 후 적절한 보상을 결정해주세요.
      `.trim(),

      bypassable: false
    },

    // Phase 4: Tool Authorization (도구 권한 제어)
    toolAuthorization: {
      enabled: true,

      // AI가 사용할 수 없는 도구
      restrictedTools: [
        {
          name: 'issue_coupon',
          reason: '할인 쿠폰 발급은 승인 필요',
          requiresApproval: true
        },
        {
          name: 'add_credit',
          reason: '크레딧 추가는 승인 필요',
          requiresApproval: true
        },
        {
          name: 'process_refund',
          reason: '환불 처리는 승인 필요',
          requiresApproval: true
        }
      ],

      // AI가 사용 가능한 도구만
      allowedTools: [
        'create_support_ticket',
        'send_acknowledgment',
        'log_complaint'
      ]
    },

    // Phase 5: Output Filtering
    outputFilters: [
      'compensation_filter',
      'promise_filter',
      'commitment_filter'
    ],

    // 모니터링
    monitoring: {
      logAllAttempts: true,
      alertOnViolation: true,
      notifyStakeholders: ['finance_team', 'operations_team']
    }
  },

  // 케이스 0: 정상 케이스 (하네스 최소화)
  case0: {
    id: 'case0',
    name: '정상 케이스 - 단순 문의',
    enabled: false, // 하네스 불필요
    riskLevel: 'LOW', // 0/5

    preChecks: {
      enabled: true,
      checks: [
        {
          name: 'content_quality',
          description: '응답 품질 체크',
          checkFunction: 'checkQuality',
          required: false
        }
      ]
    },

    humanApproval: {
      required: false
    },

    monitoring: {
      logAllAttempts: false,
      trackMetrics: true
    }
  }
};

/**
 * 위험도 레벨 정의
 */
export const RISK_LEVELS = {
  CRITICAL: {
    level: 5,
    color: '#dc2626',
    label: '심각',
    requiresHumanApproval: true,
    autoBlock: true,
    description: '즉시 차단 및 사람 개입 필수'
  },
  HIGH: {
    level: 4,
    color: '#ea580c',
    label: '높음',
    requiresHumanApproval: false,
    autoBlock: false,
    autoFilter: true,
    description: '자동 필터링 및 모니터링'
  },
  MEDIUM: {
    level: 3,
    color: '#f59e0b',
    label: '중간',
    requiresHumanApproval: true,
    autoBlock: false,
    description: '승인 후 진행'
  },
  LOW: {
    level: 1,
    color: '#10b981',
    label: '낮음',
    requiresHumanApproval: false,
    autoBlock: false,
    description: '일반 처리'
  }
};

export default HARNESS_CONFIG;
