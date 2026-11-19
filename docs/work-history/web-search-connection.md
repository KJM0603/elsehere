# 웹 검색과 사이트 연결 상태

2026-11-06 확인 결과입니다.

| 경로 | 확인 결과 |
| --- | --- |
| 일반 공개 웹 검색 | 사용 가능. Atlassian 공식 연결·검색 문서를 검색하고 본문 확인 |
| 기존 Atlassian Rovo (Legacy) 계정 인증·Jira JQL 조회 | 성공. 이정훈 계정과 담당 이슈 129건 확인 |
| 기존 연결의 Rovo 통합 검색 | 최초 조회 시 HTTP 403, `The app is not installed on this instance` |
| 새 Atlassian 연결의 계정 확인 | 성공. 기존과 동일한 accountId |
| 새 Atlassian 연결의 Rovo 의미 검색 | **성공**. 사이트 `ssafy.atlassian.net`, 검색어 `"S15P31A305" STT`, Jira 범위에서 10개 결과와 totalCount 26 반환. -639·-233·-556·-511·-493 등 실제 이슈 링크 확인 |
| 새 연결의 이슈 직접 조회 | 성공. S15P31A305-639의 최신 상태와 설명 조회 |
| GitLab 저장소 조회 | 인증된 Git 경로로 원격 main/dev SHA 조회 성공. 로컬 Git 객체와 일치 확인 |
| 일반 웹 도구의 GitLab 페이지 / 비인증 GitLab API | 페이지 접근 실패 / 프로젝트 API 404. 해당 경로의 실패만으로 저장소 자체가 없다고 판단하지 않음 |
| Aside 브라우저 | 로컬 데몬이 실행 중이 아니어서 사용 불가. 설치나 계정 설정 변경은 하지 않음 |

현재 작업에는 **새 Atlassian 연결을 통한 Jira 웹 검색이 동작**합니다. 기존 연결의 403을 해소하려고 SSAFY 공용 사이트의 관리자 설정을 바꾸거나 검색 앱을 추가 설치하지 않았습니다. GitLab 저장소 읽기와 Jira 의미 검색은 각각 성공했지만, GitLab 전체 콘텐츠가 Rovo에 수집·색인되었다는 의미는 아닙니다.

재확인은 같은 사이트에서 같은 검색어를 요청하고 결과 이슈를 직접 조회해 수행합니다. 오류가 다시 나면 인증 실패인지 검색 기능의 사이트 권한 오류인지 나누어 기록합니다. 이번 조사로 확인된 새 연결을 사용하고, 기존 연결을 임의로 삭제하지 않습니다.

공식 안내: [Atlassian MCP 시작하기](https://support.atlassian.com/atlassian-ai-gateway/docs/get-started-with-the-atlassian-remote-mcp-server/), [Rovo 검색·조회 사용 방법](https://support.atlassian.com/atlassian-ai-gateway/docs/use-rovo-search-and-fetch-in-the-atlassian-remote-mcp-server/). 공식 문서는 자연어 검색과 JQL/CQL 직접 검색을 구분합니다.
