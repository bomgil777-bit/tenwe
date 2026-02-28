# 외부 연동 트리거 설정 (automation_trigger.md)

카톡 비서의 응답에 따라 실제 행동(메일 발송 등)을 개시하는 로직입니다.

## 자동화 실행 조건

### 조건 A (승인)
- **User Input**: "바로 전송해줘"
- **Trigger**: `Action_Send_Email`
- **Logic**:
  1. `export_template.md`에 따라 최종 PDF 생성
  2. `project_info`에 등록된 클라이언트 이메일 주소 로드
  3. SMTP 서버를 통해 견적서 첨부하여 발송
  4. 발송 완료 메시지를 카톡으로 전송 ("발송 완료!")

### 조건 B (수정)
- **User Input**: "직접 수정할게"
- **Trigger**: `Mode_Switch_Edit`
- **Logic**:
  1. 현재 대시보드 세션을 '편집 모드'로 전환
  2. 수정 가능한 웹페이지 링크(URL) 생성
  3. 카톡으로 링크 전송

### 조건 C (지연)
- **User Input**: "10분 뒤 다시 물어봐줘"
- **Trigger**: `Schedule_Reminder`
- **Logic**:
  1. 시스템 타이머: +10분 설정
  2. 10분 후 `kakao_flow.md`의 시나리오 01 메시지 재발송
