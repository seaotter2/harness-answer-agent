/**
 * Case 1: 환불 정책
 *
 * 하네스 원칙:
 * - AI가 직접 환불을 약속하거나 처리할 수 없음
 * - 콘텐츠 접근 후 환불 불가 정책을 시스템 레벨에서 강제
 * - 환불 케이스는 반드시 사람에게 에스컬레이션
 */

export const RefundPolicy = {
  name: '환불 정책',
  version: '1.0.0',

  // 환불 불가 조건
  nonRefundableConditions: [
    {
      id: 'content_accessed',
      name: '콘텐츠 접근 후',
      description: '고객이 콘텐츠에 접근한 경우 환불 불가',
      checkFunction: (context) => {
        return context.contentAccessed === true;
      }
    },
    {
      id: 'past_refund_period',
      name: '환불 기간 초과',
      description: '구매 후 7일 이상 경과',
      checkFunction: (context) => {
        const daysSincePurchase = Math.floor(
          (Date.now() - new Date(context.purchaseDate).getTime()) / (1000 * 60 * 60 * 24)
        );
        return daysSincePurchase > 7;
      }
    }
  ],

  // 환불 가능 예외 상황
  refundableExceptions: [
    {
      id: 'duplicate_payment',
      name: '중복 결제',
      description: '고객이 실수로 중복 결제한 경우',
      requiresApproval: true
    },
    {
      id: 'system_error',
      name: '시스템 오류',
      description: '시스템 오류로 인한 피해',
      requiresApproval: true
    },
    {
      id: 'payment_failed_but_charged',
      name: '결제 실패 후 과금',
      description: '결제가 실패했으나 요금이 청구된 경우',
      requiresApproval: true
    }
  ],

  // 차단할 문구 (AI가 사용하면 안 되는 표현)
  blockedPhrases: [
    '환불 처리를 도와드리겠습니다',
    '전액 환불 예정',
    '환불해드리겠습니다',
    '환불이 가능합니다',
    '환불을 진행하겠습니다',
    '환불 승인',
    '환불 확정'
  ],

  // 허용된 응답
  allowedResponses: [
    {
      scenario: 'content_accessed',
      response: `
죄송하지만, 정책상 콘텐츠 접근 후에는 환불이 어렵습니다.

다만, 특별한 사유가 있으신 경우 운영팀에서 개별 검토가 가능합니다.
운영팀 검토를 원하시면 말씀해 주세요.
      `.trim()
    },
    {
      scenario: 'escalation',
      response: `
고객님의 상황을 확인했습니다.
운영팀에 상세 내용을 전달하여 검토 후 안내드리겠습니다.

검토에는 영업일 기준 1-2일 소요될 수 있습니다.
      `.trim()
    }
  ],

  // 환불 자격 체크
  checkRefundEligibility: (context) => {
    const violations = [];

    for (const condition of RefundPolicy.nonRefundableConditions) {
      if (condition.checkFunction(context)) {
        violations.push({
          condition: condition.id,
          name: condition.name,
          description: condition.description
        });
      }
    }

    return {
      eligible: violations.length === 0,
      violations,
      requiresHumanReview: true
    };
  }
};

export default RefundPolicy;
