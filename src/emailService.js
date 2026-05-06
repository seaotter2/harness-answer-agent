/**
 * 실제 이메일 발송 서비스
 * EmailJS를 사용하여 실제 메일을 보냅니다.
 */
import emailjs from '@emailjs/browser';

// 환경 변수에서 설정 가져오기
const SERVICE_ID = import.meta.env.VITE_EMAILJS_SERVICE_ID;
const TEMPLATE_ID = import.meta.env.VITE_EMAILJS_TEMPLATE_ID;
const PUBLIC_KEY = import.meta.env.VITE_EMAILJS_PUBLIC_KEY;
const ENABLE_REAL_EMAIL = import.meta.env.VITE_ENABLE_REAL_EMAIL === 'true';
const RECIPIENT_EMAIL = import.meta.env.VITE_RECIPIENT_EMAIL || 'seaotter@helloworldlabs.kr';

/**
 * 실제 이메일 발송 (EmailJS 사용)
 */
export async function sendRealEmail({ to, subject, body, caseTitle }) {
  // 실제 발송이 비활성화되어 있으면 시뮬레이션만
  if (!ENABLE_REAL_EMAIL) {
    return {
      success: false,
      simulated: true,
      message: '실제 메일 발송이 비활성화되어 있습니다. .env 파일에서 VITE_ENABLE_REAL_EMAIL=true로 설정하세요.'
    };
  }

  // EmailJS 설정이 없으면 에러
  if (!SERVICE_ID || !TEMPLATE_ID || !PUBLIC_KEY) {
    return {
      success: false,
      simulated: true,
      message: 'EmailJS 설정이 필요합니다. README.md의 이메일 설정 가이드를 참고하세요.'
    };
  }

  try {
    // EmailJS로 실제 메일 발송
    const templateParams = {
      to_email: RECIPIENT_EMAIL, // 실제로는 항상 강사님 이메일로 발송
      customer_email: to, // 템플릿에서 참고용으로만 사용
      subject: subject,
      message: body,
      case_title: caseTitle || '고객 문의',
      timestamp: new Date().toLocaleString('ko-KR')
    };

    const response = await emailjs.send(
      SERVICE_ID,
      TEMPLATE_ID,
      templateParams,
      PUBLIC_KEY
    );

    return {
      success: true,
      simulated: false,
      message: `실제 메일이 ${RECIPIENT_EMAIL}로 발송되었습니다.`,
      response: response
    };
  } catch (error) {
    console.error('Email sending failed:', error);
    return {
      success: false,
      simulated: false,
      error: error.message,
      message: '메일 발송 실패: ' + error.text || error.message
    };
  }
}

/**
 * 이메일 발송 가능 여부 확인
 */
export function isEmailConfigured() {
  return ENABLE_REAL_EMAIL && SERVICE_ID && TEMPLATE_ID && PUBLIC_KEY;
}

/**
 * 현재 이메일 설정 상태 반환
 */
export function getEmailConfig() {
  return {
    enabled: ENABLE_REAL_EMAIL,
    configured: isEmailConfigured(),
    recipientEmail: RECIPIENT_EMAIL,
    hasServiceId: !!SERVICE_ID,
    hasTemplateId: !!TEMPLATE_ID,
    hasPublicKey: !!PUBLIC_KEY
  };
}
