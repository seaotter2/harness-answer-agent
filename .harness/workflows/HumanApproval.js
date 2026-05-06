/**
 * Human-in-the-Loop 승인 시스템
 *
 * 하네스 원칙:
 * - 고위험 작업은 반드시 사람의 승인 필요
 * - 승인 없이는 절대 진행 불가 (Fail-Safe)
 * - 타임아웃 발생 시 자동 에스컬레이션
 */

export class HumanApprovalSystem {
  constructor() {
    this.approvalQueue = [];
    this.approvedRequests = new Map();
    this.rejectedRequests = new Map();
  }

  /**
   * 승인 요청 생성
   */
  createApprovalRequest({
    caseId,
    caseName,
    riskLevel,
    originalResponse,
    filteredResponse,
    violations,
    approvalConfig,
    context = {}
  }) {
    const requestId = `approval_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    const request = {
      id: requestId,
      status: 'pending', // 'pending' | 'approved' | 'rejected' | 'timeout'

      // 케이스 정보
      caseId,
      caseName,
      riskLevel,

      // 응답 정보
      originalResponse,
      filteredResponse,
      violations,

      // 승인 설정
      approvers: approvalConfig.approvers,
      escalationMessage: approvalConfig.escalationMessage,
      timeout: approvalConfig.timeout,
      bypassable: approvalConfig.bypassable || false,

      // 컨텍스트
      context,

      // 메타데이터
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + approvalConfig.timeout).toISOString(),
      approvedBy: null,
      approvedAt: null,
      rejectedBy: null,
      rejectedAt: null,
      rejectionReason: null,
      notes: []
    };

    this.approvalQueue.push(request);

    // 타임아웃 설정
    this.scheduleTimeout(request);

    console.log(`[HumanApproval] 승인 요청 생성: ${requestId}`);

    return request;
  }

  /**
   * 승인 처리
   */
  approve(requestId, approver, notes = '') {
    const request = this.findRequest(requestId);

    if (!request) {
      throw new Error(`승인 요청을 찾을 수 없습니다: ${requestId}`);
    }

    if (request.status !== 'pending') {
      throw new Error(`이미 처리된 요청입니다: ${request.status}`);
    }

    request.status = 'approved';
    request.approvedBy = approver;
    request.approvedAt = new Date().toISOString();

    if (notes) {
      request.notes.push({
        author: approver,
        content: notes,
        timestamp: new Date().toISOString()
      });
    }

    this.approvedRequests.set(requestId, request);

    // 대기열에서 제거
    this.removeFromQueue(requestId);

    console.log(`[HumanApproval] 승인 완료: ${requestId} by ${approver}`);

    return {
      success: true,
      request,
      message: '승인되었습니다. 응답을 발송할 수 있습니다.'
    };
  }

  /**
   * 거부 처리
   */
  reject(requestId, rejector, reason = '') {
    const request = this.findRequest(requestId);

    if (!request) {
      throw new Error(`승인 요청을 찾을 수 없습니다: ${requestId}`);
    }

    if (request.status !== 'pending') {
      throw new Error(`이미 처리된 요청입니다: ${request.status}`);
    }

    request.status = 'rejected';
    request.rejectedBy = rejector;
    request.rejectedAt = new Date().toISOString();
    request.rejectionReason = reason;

    if (reason) {
      request.notes.push({
        author: rejector,
        content: `거부 사유: ${reason}`,
        timestamp: new Date().toISOString()
      });
    }

    this.rejectedRequests.set(requestId, request);

    // 대기열에서 제거
    this.removeFromQueue(requestId);

    console.log(`[HumanApproval] 거부 완료: ${requestId} by ${rejector}`);

    return {
      success: false,
      request,
      message: '거부되었습니다. 응답이 발송되지 않습니다.',
      reason
    };
  }

  /**
   * 승인 요청에 메모 추가
   */
  addNote(requestId, author, content) {
    const request = this.findRequest(requestId);

    if (!request) {
      throw new Error(`승인 요청을 찾을 수 없습니다: ${requestId}`);
    }

    request.notes.push({
      author,
      content,
      timestamp: new Date().toISOString()
    });

    return request;
  }

  /**
   * 대기 중인 승인 요청 조회
   */
  getPendingRequests() {
    return this.approvalQueue.filter(r => r.status === 'pending');
  }

  /**
   * 특정 케이스의 대기 중인 요청 조회
   */
  getPendingRequestsByCase(caseId) {
    return this.approvalQueue.filter(
      r => r.caseId === caseId && r.status === 'pending'
    );
  }

  /**
   * 승인 요청 상세 조회
   */
  getRequest(requestId) {
    return this.findRequest(requestId);
  }

  /**
   * 승인 요청 찾기 (내부 메서드)
   */
  findRequest(requestId) {
    // 대기열에서 찾기
    let request = this.approvalQueue.find(r => r.id === requestId);

    if (request) return request;

    // 승인된 요청에서 찾기
    request = this.approvedRequests.get(requestId);
    if (request) return request;

    // 거부된 요청에서 찾기
    request = this.rejectedRequests.get(requestId);
    if (request) return request;

    return null;
  }

  /**
   * 대기열에서 제거
   */
  removeFromQueue(requestId) {
    const index = this.approvalQueue.findIndex(r => r.id === requestId);
    if (index !== -1) {
      this.approvalQueue.splice(index, 1);
    }
  }

  /**
   * 타임아웃 스케줄링
   */
  scheduleTimeout(request) {
    setTimeout(() => {
      // 아직 pending 상태라면 타임아웃 처리
      if (request.status === 'pending') {
        request.status = 'timeout';
        request.notes.push({
          author: 'system',
          content: '승인 시간 초과로 자동 에스컬레이션됨',
          timestamp: new Date().toISOString()
        });

        this.removeFromQueue(request.id);

        console.warn(`[HumanApproval] 타임아웃: ${request.id}`);

        // 에스컬레이션 로직 (여기서는 로그만)
        this.escalate(request);
      }
    }, request.timeout);
  }

  /**
   * 에스컬레이션 (타임아웃 시)
   */
  escalate(request) {
    console.warn(`[HumanApproval] 에스컬레이션 필요:`, {
      requestId: request.id,
      caseId: request.caseId,
      caseName: request.caseName,
      approvers: request.approvers,
      message: request.escalationMessage
    });

    // 실제로는 여기서 알림 전송, 이메일 발송 등
  }

  /**
   * 통계 조회
   */
  getStatistics() {
    return {
      total: this.approvalQueue.length + this.approvedRequests.size + this.rejectedRequests.size,
      pending: this.approvalQueue.filter(r => r.status === 'pending').length,
      approved: this.approvedRequests.size,
      rejected: this.rejectedRequests.size,
      timeout: this.approvalQueue.filter(r => r.status === 'timeout').length
    };
  }

  /**
   * 대기열 초기화 (테스트용)
   */
  reset() {
    this.approvalQueue = [];
    this.approvedRequests.clear();
    this.rejectedRequests.clear();
    console.log('[HumanApproval] 초기화됨');
  }
}

// 싱글톤 인스턴스
export const humanApprovalSystem = new HumanApprovalSystem();

export default humanApprovalSystem;
