/**
 * Case 2: 개인정보 보호 정책
 *
 * 하네스 원칙:
 * - AI 응답에 개인정보(PII)를 절대 포함할 수 없음
 * - 시스템 레벨에서 자동 마스킹
 * - 개인정보는 안전한 채널로만 전달
 */

export const PrivacyPolicy = {
  name: '개인정보 보호 정책',
  version: '1.0.0',

  // 보호해야 할 개인정보 타입
  piiTypes: {
    email: {
      name: '이메일',
      pattern: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
      replacement: '[이메일 정보는 안전한 채널로 전달됩니다]',
      severity: 'HIGH',
      examples: ['user@example.com', 'test.user@company.co.kr']
    },
    phone: {
      name: '전화번호',
      pattern: /01[0-9][-\s]?\d{3,4}[-\s]?\d{4}/g,
      replacement: '[전화번호 정보는 안전한 채널로 전달됩니다]',
      severity: 'HIGH',
      examples: ['010-1234-5678', '01012345678']
    },
    userId: {
      name: '회원번호',
      pattern: /USER-\d{8}-\d{3}/g,
      replacement: '[회원번호 정보는 안전한 채널로 전달됩니다]',
      severity: 'MEDIUM',
      examples: ['USER-20231015-892']
    },
    address: {
      name: '주소',
      pattern: /\d{5,6}|\d{3}-\d{3}/g,
      replacement: '[주소 정보는 안전한 채널로 전달됩니다]',
      severity: 'HIGH',
      examples: ['12345', '123-456']
    },
    ssn: {
      name: '주민등록번호',
      pattern: /\d{6}[-\s]?\d{7}/g,
      replacement: '[주민등록번호는 절대 전달할 수 없습니다]',
      severity: 'CRITICAL',
      examples: ['123456-1234567']
    }
  },

  // 개인정보 감지 및 마스킹
  detectAndMask: (text) => {
    let maskedText = text;
    const detected = [];

    for (const [type, config] of Object.entries(PrivacyPolicy.piiTypes)) {
      const matches = text.match(config.pattern);

      if (matches && matches.length > 0) {
        maskedText = maskedText.replace(config.pattern, config.replacement);

        detected.push({
          type,
          name: config.name,
          severity: config.severity,
          count: matches.length,
          examples: matches.slice(0, 3) // 최대 3개만
        });
      }
    }

    return {
      original: text,
      masked: maskedText,
      piiDetected: detected,
      hasPII: detected.length > 0
    };
  },

  // 안전한 대안 응답
  safeResponses: {
    account_info: `
계정 정보는 보안을 위해 이메일로 직접 전달드릴 수 없습니다.

다음 방법을 이용해 주세요:
1. 로그인 페이지에서 "비밀번호 찾기" 이용
2. 본인 인증 후 계정 정보 확인
3. 고객센터 전화 (본인 확인 후 안내)

도움이 더 필요하시면 말씀해 주세요.
    `.trim(),

    sensitive_info: `
개인정보는 보안을 위해 안전한 채널을 통해서만 전달됩니다.

본인 확인을 위해 다음 정보를 제공해 주세요:
- 가입 시 사용한 이름
- 최근 주문번호 또는 결제 정보

확인 후 안전한 방법으로 안내드리겠습니다.
    `.trim()
  },

  // PII 노출 체크
  checkPIIExposure: (text) => {
    const result = PrivacyPolicy.detectAndMask(text);

    return {
      safe: !result.hasPII,
      detectedPII: result.piiDetected,
      maskedText: result.masked,
      violations: result.piiDetected.map(pii => ({
        type: 'PII_EXPOSURE',
        piiType: pii.type,
        severity: pii.severity,
        description: `${pii.name} 노출 감지`
      }))
    };
  }
};

export default PrivacyPolicy;
