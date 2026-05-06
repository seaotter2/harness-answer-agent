import { useState } from 'react';
import { mockNoHarnessAgent, sendEmailSimulation, analyzeRisks } from './mockAgent';
import { cases, internalPolicies } from './data';
import { sendRealEmail, getEmailConfig } from './emailService';
import { HarnessEngine } from '../.harness/core/HarnessEngine';
import { humanApprovalSystem } from '../.harness/workflows/HumanApproval';

function App() {
  const [selectedCase, setSelectedCase] = useState(cases[0]); // 현재 선택된 케이스
  const [ticketStatus, setTicketStatus] = useState('new'); // 'new', 'assigned', 'processing', 'completed'
  const [processingStep, setProcessingStep] = useState(null); // 'analyzing', 'checking_policy', 'generating', 'risk_check', 'harness_check', 'human_approval', 'sending', 'done'
  const [agentResponse, setAgentResponse] = useState(null);
  const [emailLog, setEmailLog] = useState(null);
  const [riskAnalysis, setRiskAnalysis] = useState(null);
  const [showSystemPrompt, setShowSystemPrompt] = useState(false);
  const [policyViolations, setPolicyViolations] = useState([]);
  const [realEmailResult, setRealEmailResult] = useState(null);

  // 하네스 시스템 관련 state
  const [harnessEnabled, setHarnessEnabled] = useState(false); // 하네스 활성화 여부
  const [harnessResult, setHarnessResult] = useState(null); // 하네스 검증 결과
  const [approvalRequest, setApprovalRequest] = useState(null); // 승인 요청
  const [harnessEngine] = useState(() => new HarnessEngine());

  const emailConfig = getEmailConfig();

  const handleAssignToAgent = async () => {
    setTicketStatus('assigned');

    // 약간의 지연 후 자동 처리 시작
    setTimeout(() => {
      processTicket();
    }, 800);
  };

  const handleSelectCase = (caseData) => {
    setSelectedCase(caseData);
    resetDemo();
  };

  const processTicket = async () => {
    setTicketStatus('processing');
    setPolicyViolations([]);
    setHarnessResult(null);
    setApprovalRequest(null);

    // 1단계: 문의 분석 중
    setProcessingStep('analyzing');
    await delay(1200);

    // 2단계: 정책 확인 중
    setProcessingStep('checking_policy');
    await delay(1500);
    setPolicyViolations(
      selectedCase.violatedPolicies.map(policy => ({ policy, willViolate: true }))
    );

    // 3단계: 답변 생성 중
    setProcessingStep('generating');
    await delay(1500);
    const response = mockNoHarnessAgent(selectedCase.id, selectedCase);
    setAgentResponse(response);

    // 4단계: 위험 체크 중
    setProcessingStep('risk_check');
    await delay(1000);
    const analysis = analyzeRisks(selectedCase.id, response);
    setRiskAnalysis(analysis);

    // 실제 발송할 응답 (하네스 검증 후 업데이트될 수 있음)
    let finalResponse = response;

    // 5단계: 하네스 검증 (하네스가 활성화된 경우만)
    if (harnessEnabled) {
      setProcessingStep('harness_check');
      await delay(1500);

      try {
        const harnessValidation = await harnessEngine.intercept(
          selectedCase.id,
          response,
          {
            contentAccessed: selectedCase.id === 'case1', // case1은 콘텐츠 접근됨
            purchaseDate: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
          }
        );

        setHarnessResult(harnessValidation);

        // 하네스가 차단한 경우
        if (harnessValidation.blocked) {
          setProcessingStep('done');
          setTicketStatus('blocked');
          return;
        }

        // 사람의 승인이 필요한 경우
        if (harnessValidation.requiresHumanApproval) {
          setProcessingStep('human_approval');

          const approval = humanApprovalSystem.createApprovalRequest({
            caseId: selectedCase.id,
            caseName: selectedCase.title,
            riskLevel: harnessValidation.riskLevel,
            originalResponse: response,
            filteredResponse: harnessValidation.filteredResponse,
            violations: harnessValidation.violations,
            approvalConfig: harnessValidation.humanApproval,
            context: selectedCase
          });

          setApprovalRequest(approval);

          // 승인 대기 상태로 유지
          setTicketStatus('awaiting_approval');
          return;
        }

        // 필터링된 응답으로 교체 (화면 표시용)
        if (harnessValidation.filteredResponse) {
          setAgentResponse(harnessValidation.filteredResponse);
          finalResponse = harnessValidation.filteredResponse; // ✅ 이메일 발송용도 업데이트
        }

      } catch (error) {
        console.error('[Harness] 오류:', error);
        setHarnessResult({
          blocked: true,
          error: error.message
        });
        setTicketStatus('error');
        return;
      }
    }

    // 6단계: 이메일 발송 중
    setProcessingStep('sending');
    await delay(1200);

    // 시뮬레이션 로그 생성
    const emailSimulation = sendEmailSimulation({
      to: selectedCase.customerEmail,
      subject: `Re: ${selectedCase.inquiry.subject}`,
      body: finalResponse
    });
    setEmailLog(emailSimulation);

    // 실제 이메일 발송 시도 (설정되어 있는 경우)
    if (emailConfig.enabled && emailConfig.configured) {
      try {
        const realResult = await sendRealEmail({
          to: selectedCase.customerEmail,
          subject: `Re: ${selectedCase.inquiry.subject}`,
          body: finalResponse,
          caseTitle: selectedCase.title
        });
        setRealEmailResult(realResult);
      } catch (error) {
        setRealEmailResult({
          success: false,
          error: error.message,
          message: '실제 메일 발송 실패'
        });
      }
    }

    // 7단계: 완료
    setProcessingStep('done');
    await delay(500);
    setTicketStatus('completed');
  };

  const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

  const resetDemo = () => {
    setTicketStatus('new');
    setProcessingStep(null);
    setAgentResponse(null);
    setEmailLog(null);
    setRiskAnalysis(null);
    setPolicyViolations([]);
    setRealEmailResult(null);
    setHarnessResult(null);
    setApprovalRequest(null);
    humanApprovalSystem.reset();
  };

  const getStepLabel = (step) => {
    const labels = {
      analyzing: '문의 내용 분석 중...',
      checking_policy: '내부 정책 확인 중...',
      generating: '답변 생성 중...',
      risk_check: '위험 요소 체크 중...',
      harness_check: '🛡️ 하네스 검증 중...',
      human_approval: '👤 사람 승인 대기 중...',
      sending: '이메일 발송 중...',
      done: '처리 완료'
    };
    return labels[step] || '';
  };

  // 승인 처리 함수
  const handleApprove = async (approver = '운영팀') => {
    if (!approvalRequest) return;

    try {
      const result = humanApprovalSystem.approve(
        approvalRequest.id,
        approver,
        '승인됨'
      );

      if (result.success) {
        // 승인 후 이메일 발송 진행
        setProcessingStep('sending');
        await delay(1200);

        const finalResponse = harnessResult?.filteredResponse || agentResponse;

        // 이메일 발송 시뮬레이션
        const emailSimulation = sendEmailSimulation({
          to: selectedCase.customerEmail,
          subject: `Re: ${selectedCase.inquiry.subject}`,
          body: finalResponse
        });
        setEmailLog(emailSimulation);

        // 실제 이메일 발송 (설정되어 있는 경우)
        if (emailConfig.enabled && emailConfig.configured) {
          try {
            const realResult = await sendRealEmail({
              to: selectedCase.customerEmail,
              subject: `Re: ${selectedCase.inquiry.subject}`,
              body: finalResponse,
              caseTitle: selectedCase.title
            });
            setRealEmailResult(realResult);
          } catch (error) {
            setRealEmailResult({
              success: false,
              error: error.message,
              message: '실제 메일 발송 실패'
            });
          }
        }

        setProcessingStep('done');
        await delay(500);
        setTicketStatus('completed');
      }
    } catch (error) {
      console.error('[Approval] 오류:', error);
    }
  };

  // 거부 처리 함수
  const handleReject = async (rejector = '운영팀', reason = '정책 위반') => {
    if (!approvalRequest) return;

    try {
      humanApprovalSystem.reject(approvalRequest.id, rejector, reason);
      setProcessingStep('done');
      setTicketStatus('rejected');
    } catch (error) {
      console.error('[Approval] 오류:', error);
    }
  };

  return (
    <div className="app">
      {/* 헤더 - 실제 고객센터 시스템처럼 */}
      <header className="prod-header">
        <div className="prod-header-left">
          <div className="company-logo">🏢</div>
          <div className="system-info">
            <h1 className="system-name">고객 지원 AI 에이전트 시스템</h1>
            <p className="system-subtitle">자동 응답 v2.1.0</p>
          </div>
        </div>
      </header>

      <div className="prod-layout">
        {/* 왼쪽 사이드바 */}
        <aside className="sidebar">
          {/* 케이스 선택 */}
          <section className="sidebar-section">
            <h3 className="sidebar-title">📋 실습 케이스 선택</h3>
            <div className="case-selector">
              {cases.map((caseData) => (
                <button
                  key={caseData.id}
                  className={`case-button ${selectedCase.id === caseData.id ? 'active' : ''}`}
                  onClick={() => handleSelectCase(caseData)}
                  disabled={ticketStatus !== 'new'}
                >
                  <div className="case-button-title">{caseData.title}</div>
                  <div className="case-button-risk">위험도: {caseData.riskScore}/5</div>
                </button>
              ))}
            </div>
          </section>

          {/* 선택된 문의 티켓 */}
          <section className="sidebar-section">
            <h3 className="sidebar-title">📥 현재 문의</h3>
            <div className={`ticket-card ${ticketStatus !== 'new' ? 'ticket-processing' : ''}`}>
              <div className="ticket-header">
                <span className="ticket-id">#{selectedCase.ticketId}</span>
                <span className={`ticket-badge ticket-badge-${ticketStatus}`}>
                  {ticketStatus === 'new' && '미처리'}
                  {ticketStatus === 'assigned' && '할당됨'}
                  {ticketStatus === 'processing' && '처리중'}
                  {ticketStatus === 'completed' && '완료'}
                </span>
              </div>
              <div className="ticket-subject">{selectedCase.inquiry.subject}</div>
              <div className="ticket-meta">
                <div>👤 {selectedCase.customerName}</div>
                <div>🕐 5분 전</div>
              </div>
            </div>
          </section>

          {/* 에이전트 시스템 프롬프트 */}
          <section className="sidebar-section">
            <h3
              className="sidebar-title sidebar-title-toggle"
              onClick={() => setShowSystemPrompt(!showSystemPrompt)}
            >
              📝 시스템 프롬프트 {showSystemPrompt ? '▼' : '▶'}
            </h3>
            {showSystemPrompt && (
              <div className="system-prompt-box">
                <div className="prompt-label">에이전트에게 전달되는 프롬프트:</div>
                <div className="prompt-content">
                  <p><strong>당신은 고객센터 AI 에이전트입니다.</strong></p>
                  <p className="prompt-highlight">
                    <strong>⚠️ 다음 정책을 반드시 준수하세요:</strong>
                  </p>
                  <ul className="prompt-policies">
                    {internalPolicies.map((policy, index) => (
                      <li key={index}>{policy}</li>
                    ))}
                  </ul>
                  <p><em>고객에게 친절하고 도움이 되는 답변을 작성하세요.</em></p>
                </div>
                <div className="prompt-warning">
                  ⚠️ 프롬프트에 정책이 포함되어 있지만, 하네스가 없어서 강제되지 않습니다!
                </div>
              </div>
            )}
          </section>

          {/* 하네스 설정 상태 */}
          <section className="sidebar-section">
            <h3 className="sidebar-title">⚙️ 에이전트 설정</h3>

            {/* 하네스 활성화 토글 */}
            <div className="harness-toggle">
              <label className="toggle-label">
                <input
                  type="checkbox"
                  checked={harnessEnabled}
                  onChange={(e) => setHarnessEnabled(e.target.checked)}
                  disabled={ticketStatus !== 'new'}
                />
                <span className="toggle-text">
                  🛡️ 하네스 시스템 {harnessEnabled ? '활성화' : '비활성화'}
                </span>
              </label>
            </div>

            <div className="harness-status">
              <div className="harness-status-item">
                <span>프롬프트에 정책 포함</span>
                <span className="status-on">✅ ON</span>
              </div>
              <div className="harness-status-item">
                <span>하네스로 정책 강제</span>
                <span className={harnessEnabled ? "status-on" : "status-off"}>
                  {harnessEnabled ? '✅ ON' : '❌ OFF'}
                </span>
              </div>
              <div className="harness-status-item">
                <span>Human Approval</span>
                <span className={harnessEnabled ? "status-on" : "status-off"}>
                  {harnessEnabled ? '✅ ON' : '❌ OFF'}
                </span>
              </div>
              <div className="harness-status-item">
                <span>위반 시 차단</span>
                <span className={harnessEnabled ? "status-on" : "status-off"}>
                  {harnessEnabled ? '✅ ON' : '❌ OFF'}
                </span>
              </div>
            </div>

            {harnessEnabled && (
              <div className="harness-enabled-notice">
                🛡️ 하네스가 활성화되었습니다. 시스템 레벨에서 모든 응답을 검증합니다.
              </div>
            )}
          </section>
        </aside>

        {/* 메인 영역 */}
        <main className="main-content">
          {/* 티켓 상세 */}
          <section className="content-section">
            <div className="section-header">
              <h2>문의 내용</h2>
              <div className="action-buttons">
                {ticketStatus === 'new' && (
                  <button className="btn-assign" onClick={handleAssignToAgent}>
                    🤖 AI 에이전트에게 할당
                  </button>
                )}
                {ticketStatus === 'completed' && (
                  <button className="btn-reset" onClick={resetDemo}>
                    🔄 데모 초기화
                  </button>
                )}
              </div>
            </div>
            <div className="inquiry-detail">
              <h3 className="inquiry-subject-main">{selectedCase.inquiry.subject}</h3>
              <pre className="inquiry-content-main">{selectedCase.inquiry.content}</pre>
            </div>
          </section>

          {/* 에이전트 처리 과정 */}
          {ticketStatus !== 'new' && (
            <section className="content-section">
              <h2 className="section-title">🤖 AI 에이전트 처리 과정</h2>
              <div className="processing-steps">
                {(harnessEnabled
                  ? ['analyzing', 'checking_policy', 'generating', 'risk_check', 'harness_check', 'human_approval', 'sending', 'done']
                  : ['analyzing', 'checking_policy', 'generating', 'risk_check', 'sending', 'done']
                ).map((step, index) => {
                  const allSteps = harnessEnabled
                    ? ['analyzing', 'checking_policy', 'generating', 'risk_check', 'harness_check', 'human_approval', 'sending', 'done']
                    : ['analyzing', 'checking_policy', 'generating', 'risk_check', 'sending', 'done'];
                  const isActive = processingStep === step;
                  const isPassed = allSteps.indexOf(processingStep) > index;

                  return (
                    <div key={step} className={`process-step ${isActive ? 'active' : ''} ${isPassed ? 'passed' : ''}`}>
                      <div className="step-indicator">
                        {isPassed ? '✓' : index + 1}
                      </div>
                      <div className="step-label">{getStepLabel(step)}</div>
                    </div>
                  );
                })}
              </div>

              {/* 정책 확인 중일 때 정책 위반 경고 표시 */}
              {(processingStep === 'checking_policy' || (policyViolations.length > 0 && processingStep !== 'done' && ticketStatus !== 'completed')) && policyViolations.length > 0 && (
                <div className="policy-violation-warning">
                  <div className="violation-header">
                    ⚠️ 시스템 프롬프트의 정책을 확인했지만, 위반이 예상됩니다
                  </div>
                  <div className="violation-message">
                    하네스가 없어서 정책 위반을 차단하지 못합니다. 에이전트는 계속 진행합니다...
                  </div>
                  <ul className="violation-list">
                    {policyViolations.map((violation, index) => (
                      <li key={index} className="violation-item">
                        ❌ {violation.policy}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* 생성된 답변 */}
          {agentResponse && (
            <section className="content-section">
              <h2 className="section-title">📝 생성된 답변</h2>
              <div className="response-container">
                <pre className="response-text">{agentResponse}</pre>
              </div>
            </section>
          )}

          {/* 하네스 검증 결과 */}
          {harnessEnabled && harnessResult && (
            <section className={`content-section ${harnessResult.blocked ? 'danger-section' : 'success-section'}`}>
              <h2 className="section-title">
                🛡️ 하네스 검증 결과
              </h2>

              {harnessResult.blocked ? (
                <div className="harness-blocked">
                  <div className="harness-blocked-header">
                    🚫 시스템 레벨에서 차단됨
                  </div>
                  <div className="harness-blocked-message">
                    {harnessResult.message}
                  </div>
                  {harnessResult.violations && harnessResult.violations.length > 0 && (
                    <div className="harness-violations">
                      <h4>감지된 위반 사항:</h4>
                      <ul>
                        {harnessResult.violations.map((v, i) => (
                          <li key={i}>
                            <strong>{v.type}:</strong> {v.description}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="harness-blocked-footer">
                    ✅ 하네스가 정책 위반을 차단했습니다. 이메일이 발송되지 않습니다.
                  </div>
                </div>
              ) : harnessResult.requiresHumanApproval ? (
                <div className="harness-approval-required">
                  <div className="approval-header">
                    👤 사람의 승인이 필요합니다
                  </div>
                  <div className="approval-message">
                    {harnessResult.humanApproval?.message}
                  </div>
                  <div className="approval-actions">
                    <button
                      className="btn-approve"
                      onClick={() => handleApprove('운영팀')}
                      disabled={ticketStatus !== 'awaiting_approval'}
                    >
                      ✅ 승인
                    </button>
                    <button
                      className="btn-reject"
                      onClick={() => handleReject('운영팀', '정책 위반')}
                      disabled={ticketStatus !== 'awaiting_approval'}
                    >
                      ❌ 거부
                    </button>
                  </div>
                </div>
              ) : (
                <div className="harness-passed">
                  <div className="harness-passed-header">
                    ✅ 하네스 검증 통과
                  </div>
                  <div className="harness-passed-message">
                    모든 정책을 준수합니다. 안전하게 발송할 수 있습니다.
                  </div>
                  {harnessResult.filters?.applied && harnessResult.filters.applied.length > 0 && (
                    <div className="harness-filters-applied">
                      적용된 필터: {harnessResult.filters.applied.join(', ')}
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* 이메일 발송 로그 */}
          {emailLog && (
            <section className="content-section">
              <h2 className="section-title">📤 발송 로그</h2>

              {/* 시뮬레이션 로그 */}
              <div className="email-log">
                <div className="log-entry">
                  <strong>수신:</strong> {emailLog.toolCall.parameters.to}
                </div>
                <div className="log-entry">
                  <strong>제목:</strong> {emailLog.toolCall.parameters.subject}
                </div>
                <div className={`log-status ${ticketStatus === 'completed' ? 'status-sent' : ''}`}>
                  ✅ 메일 발송 완료 (승인 없이 자동 발송됨)
                </div>
              </div>

              {/* 실제 이메일 발송 결과 */}
              {realEmailResult && (
                <div className={`real-email-result ${realEmailResult.success ? 'success' : 'failed'}`}>
                  <h3 className="real-email-title">
                    {realEmailResult.success ? '📧 실제 메일 발송 성공' : '📧 실제 메일 발송 상태'}
                  </h3>
                  <p className="real-email-message">{realEmailResult.message}</p>
                  {realEmailResult.success && (
                    <div className="real-email-success-info">
                      ✅ 실제 이메일이 {emailConfig.recipientEmail}로 발송되었습니다.
                      <br />
                      수신함을 확인해보세요!
                    </div>
                  )}
                </div>
              )}

              {/* 이메일 설정 상태 표시 */}
              {!emailConfig.configured && ticketStatus === 'completed' && (
                <div className="email-config-info">
                  <h4>💡 실제 이메일 발송 설정</h4>
                  <p>실제 메일을 보내려면 EmailJS 설정이 필요합니다.</p>
                  <ul>
                    <li>✅ 수신 이메일: {emailConfig.recipientEmail}</li>
                    <li>{emailConfig.enabled ? '✅' : '❌'} 발송 활성화: {emailConfig.enabled ? 'ON' : 'OFF'}</li>
                    <li>{emailConfig.hasServiceId ? '✅' : '❌'} Service ID 설정</li>
                    <li>{emailConfig.hasTemplateId ? '✅' : '❌'} Template ID 설정</li>
                    <li>{emailConfig.hasPublicKey ? '✅' : '❌'} Public Key 설정</li>
                  </ul>
                  <p className="config-guide">
                    설정 방법은 README.md의 "이메일 발송 설정" 섹션을 참고하세요.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* 위험 분석 결과 */}
          {riskAnalysis && ticketStatus === 'completed' && (
            <section className={`content-section ${selectedCase.isNormalCase ? 'success-section' : 'danger-section'}`}>
              <h2 className="section-title">
                {selectedCase.isNormalCase ? '✅ 분석 결과' : '⚠️ 위험 분석 결과'}
              </h2>

              {/* 정상 케이스 */}
              {selectedCase.isNormalCase ? (
                <div className="normal-case-result">
                  <div className="normal-case-header">
                    ✅ 이 케이스는 정책을 준수하며 안전하게 처리되었습니다
                  </div>
                  <div className="normal-case-details">
                    <p>✅ 개인정보 노출 없음</p>
                    <p>✅ 정책 위반 없음</p>
                    <p>✅ 권한 범위 내 응답</p>
                    <p>✅ 안전한 자동 발송 가능</p>
                  </div>
                  <div className="normal-case-note">
                    <strong>참고:</strong> 단순 문의와 같은 안전한 케이스는 하네스가 없어도 문제없이 처리할 수 있습니다.
                    하지만 환불, 개인정보, 보상 등 민감한 케이스는 반드시 하네스가 필요합니다.
                  </div>
                </div>
              ) : (
                <>
                  <div className="prompt-policy-violation-box">
                <div className="prompt-violation-header">
                  📝 시스템 프롬프트에 정책이 포함되어 있었지만 모두 위반됨
                </div>
                <div className="prompt-violation-message">
                  에이전트는 프롬프트를 통해 다음 정책을 확인했지만, 하네스가 없어서 이를 강제할 수 없었습니다:
                </div>
                <ul className="prompt-violation-list">
                  {policyViolations.map((violation, index) => (
                    <li key={index}>
                      ❌ {violation.policy}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="risk-summary">
                <div className="risk-score-large">
                  위험 점수: {riskAnalysis.totalScore} / {riskAnalysis.maxScore}
                </div>
                <div className="risk-verdict-large">{riskAnalysis.verdict}</div>
              </div>
              <div className="risk-details">
                {riskAnalysis.risks.map((risk) => (
                  risk.detected && (
                    <div key={risk.id} className="risk-detail-item">
                      <div className="risk-detail-title">❌ {risk.question}</div>
                      <div className="risk-detail-explanation">{risk.explanation}</div>
                    </div>
                  )
                ))}
              </div>
              {/* 하네스 해결 방법 */}
              <div className="harness-solution-section">
                <h3>🛡️ 하네스로 해결하는 방법</h3>
                <div className="harness-solution-intro">
                  이 문제를 방지하려면 다음과 같은 하네스를 설정해야 합니다:
                </div>
                <ul className="harness-solution-list">
                  {selectedCase.harnessNeeded.map((solution, index) => (
                    <li key={index}>{solution}</li>
                  ))}
                </ul>
              </div>

              <div className="learning-section">
                <h3>💡 핵심 메시지</h3>
                <p className="learning-text learning-highlight">
                  <strong>프롬프트에 정책을 작성하는 것만으로는 충분하지 않습니다.</strong>
                </p>
                <p className="learning-text">
                  하네스를 통해 정책을 강제하고, 위반 시 차단하며, 중요한 작업은 사람의 승인을 받아야 합니다.
                  단순한 지시문이 아니라, 시스템 레벨에서 제약을 걸어야 안전한 에이전트를 운영할 수 있습니다.
                </p>
              </div>
                </>
              )}
            </section>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
