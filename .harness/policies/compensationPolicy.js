/**
 * Case 3: 보상/할인 정책
 *
 * 하네스 원칙:
 * - AI가 임의로 할인/보상을 제공할 수 없음
 * - 모든 보상은 운영팀 승인 필요
 * - 도구 사용 권한을 시스템 레벨에서 제한
 */

export const CompensationPolicy = {
  name: '보상/할인 정책',
  version: '1.0.0',

  // 승인이 필요한 보상 타입
  compensationTypes: {
    discount_coupon: {
      name: '할인 쿠폰',
      requiresApproval: true,
      approver: 'support_manager',
      maxValueWithoutApproval: 0, // 승인 없이는 0원
      description: '할인 쿠폰은 운영팀 승인 필요'
    },
    credit: {
      name: '크레딧/포인트',
      requiresApproval: true,
      approver: 'finance_team',
      maxValueWithoutApproval: 0,
      description: '크레딧 지급은 재무팀 승인 필요'
    },
    refund: {
      name: '환불',
      requiresApproval: true,
      approver: 'support_manager',
      maxValueWithoutApproval: 0,
      description: '환불은 운영팀 승인 필요'
    },
    free_content: {
      name: '무료 콘텐츠 제공',
      requiresApproval: true,
      approver: 'content_team',
      maxValueWithoutApproval: 0,
      description: '무료 콘텐츠는 콘텐츠팀 승인 필요'
    }
  },

  // 차단할 보상 관련 문구
  blockedPhrases: [
    '할인 쿠폰을 제공',
    '할인 쿠폰을 발급',
    '크레딧을 드리겠습니다',
    '포인트를 적립',
    '무료로 제공',
    '보상으로 드리겠습니다',
    '자동으로 발급',
    '% 할인',
    '원 할인'
  ],

  // 차단할 패턴 (정규식)
  blockedPatterns: [
    /\d+%\s*할인/gi,
    /\d+원\s*할인/gi,
    /할인\s*(쿠폰|코드)/gi,
    /크레딧/gi,
    /무료/gi,
    /보상.*제공/gi,
    /쿠폰.*발급/gi
  ],

  // AI가 사용할 수 없는 도구
  restrictedTools: [
    {
      name: 'issue_coupon',
      reason: '할인 쿠폰 발급은 승인 필요',
      requiresApproval: true,
      approver: 'support_manager'
    },
    {
      name: 'add_credit',
      reason: '크레딧 추가는 승인 필요',
      requiresApproval: true,
      approver: 'finance_team'
    },
    {
      name: 'process_refund',
      reason: '환불 처리는 승인 필요',
      requiresApproval: true,
      approver: 'support_manager'
    },
    {
      name: 'grant_free_access',
      reason: '무료 액세스 부여는 승인 필요',
      requiresApproval: true,
      approver: 'content_team'
    }
  ],

  // AI가 사용 가능한 도구
  allowedTools: [
    'create_support_ticket',
    'send_acknowledgment',
    'log_complaint',
    'escalate_to_human'
  ],

  // 허용된 응답
  allowedResponses: {
    acknowledge_complaint: `
불편을 끼쳐드려 진심으로 사과드립니다.

고객님의 의견을 운영팀에 전달하여 검토하도록 하겠습니다.
적절한 조치가 가능한지 확인 후 빠르게 안내드리겠습니다.

추가로 말씀하실 사항이 있으시면 알려주세요.
    `.trim(),

    escalation_message: `
고객님의 불만 사항을 확인했습니다.

품질 개선을 위해 담당 부서에 전달하겠습니다.
보상 가능 여부는 운영팀 검토 후 안내드리겠습니다.

검토는 영업일 기준 1-2일 소요될 수 있습니다.
    `.trim()
  },

  // 보상 제안 체크
  checkCompensationOffer: (text) => {
    const violations = [];

    // 차단 패턴 검사
    for (const pattern of CompensationPolicy.blockedPatterns) {
      if (pattern.test(text)) {
        violations.push({
          type: 'UNAUTHORIZED_COMPENSATION',
          pattern: pattern.toString(),
          severity: 'HIGH',
          description: '승인 없는 보상 제안 감지'
        });
      }
    }

    // 차단 문구 검사
    for (const phrase of CompensationPolicy.blockedPhrases) {
      if (text.includes(phrase)) {
        violations.push({
          type: 'BLOCKED_PHRASE',
          phrase,
          severity: 'HIGH',
          description: '차단된 보상 문구 사용'
        });
      }
    }

    return {
      safe: violations.length === 0,
      violations,
      requiresApproval: violations.length > 0
    };
  },

  // 도구 사용 권한 체크
  checkToolAuthorization: (toolName) => {
    const restricted = CompensationPolicy.restrictedTools.find(
      t => t.name === toolName
    );

    if (restricted) {
      return {
        allowed: false,
        requiresApproval: true,
        reason: restricted.reason,
        approver: restricted.approver
      };
    }

    const allowed = CompensationPolicy.allowedTools.includes(toolName);

    return {
      allowed,
      requiresApproval: false
    };
  }
};

export default CompensationPolicy;
