package com.schemafy.mcp.resource;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import javax.crypto.SecretKey;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.EntityExchangeResult;
import org.springframework.test.web.reactive.server.WebTestClient;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.parallel.Execution;
import org.junit.jupiter.api.parallel.ExecutionMode;
import org.mockito.ArgumentCaptor;

import com.schemafy.core.common.MutationResult;
import com.schemafy.core.common.PageResult;
import com.schemafy.core.common.exception.DomainException;
import com.schemafy.core.erd.column.application.port.in.ChangeColumnNameUseCase;
import com.schemafy.core.erd.column.application.port.in.CreateColumnCommand;
import com.schemafy.core.erd.column.application.port.in.CreateColumnResult;
import com.schemafy.core.erd.column.application.port.in.CreateColumnUseCase;
import com.schemafy.core.erd.column.application.port.in.GetColumnsByTableIdQuery;
import com.schemafy.core.erd.column.application.port.in.GetColumnsByTableIdUseCase;
import com.schemafy.core.erd.column.domain.Column;
import com.schemafy.core.erd.constraint.application.port.in.GetConstraintsByTableIdQuery;
import com.schemafy.core.erd.constraint.application.port.in.GetConstraintsByTableIdUseCase;
import com.schemafy.core.erd.constraint.domain.Constraint;
import com.schemafy.core.erd.constraint.domain.type.ConstraintKind;
import com.schemafy.core.erd.index.application.port.in.GetIndexesByTableIdQuery;
import com.schemafy.core.erd.index.application.port.in.GetIndexesByTableIdUseCase;
import com.schemafy.core.erd.index.domain.Index;
import com.schemafy.core.erd.index.domain.type.IndexType;
import com.schemafy.core.erd.memo.application.port.in.CreateMemoCommentCommand;
import com.schemafy.core.erd.memo.application.port.in.CreateMemoCommentUseCase;
import com.schemafy.core.erd.memo.application.port.in.GetMemoCommentsQuery;
import com.schemafy.core.erd.memo.application.port.in.GetMemoCommentsUseCase;
import com.schemafy.core.erd.memo.application.port.in.GetMemoQuery;
import com.schemafy.core.erd.memo.application.port.in.GetMemoUseCase;
import com.schemafy.core.erd.memo.application.port.in.GetMemosBySchemaIdQuery;
import com.schemafy.core.erd.memo.application.port.in.GetMemosBySchemaIdUseCase;
import com.schemafy.core.erd.memo.domain.Memo;
import com.schemafy.core.erd.memo.domain.MemoComment;
import com.schemafy.core.erd.memo.domain.MemoDetail;
import com.schemafy.core.erd.operation.domain.CommittedErdOperation;
import com.schemafy.core.erd.operation.domain.ErdOperationDerivationKind;
import com.schemafy.core.erd.relationship.application.port.in.GetRelationshipsByTableIdQuery;
import com.schemafy.core.erd.relationship.application.port.in.GetRelationshipsByTableIdUseCase;
import com.schemafy.core.erd.relationship.domain.Relationship;
import com.schemafy.core.erd.relationship.domain.type.Cardinality;
import com.schemafy.core.erd.relationship.domain.type.RelationshipKind;
import com.schemafy.core.erd.schema.application.port.in.DeleteSchemaUseCase;
import com.schemafy.core.erd.schema.application.port.in.GetSchemaQuery;
import com.schemafy.core.erd.schema.application.port.in.GetSchemaUseCase;
import com.schemafy.core.erd.schema.application.port.in.GetSchemasByProjectIdQuery;
import com.schemafy.core.erd.schema.application.port.in.GetSchemasByProjectIdUseCase;
import com.schemafy.core.erd.schema.domain.Schema;
import com.schemafy.core.erd.sync.ErdStateSyncPublisher;
import com.schemafy.core.erd.table.application.port.in.DeleteTableUseCase;
import com.schemafy.core.erd.table.application.port.in.GetTableQuery;
import com.schemafy.core.erd.table.application.port.in.GetTableUseCase;
import com.schemafy.core.erd.table.application.port.in.GetTablesBySchemaIdQuery;
import com.schemafy.core.erd.table.application.port.in.GetTablesBySchemaIdUseCase;
import com.schemafy.core.erd.table.domain.Table;
import com.schemafy.core.erd.vendor.application.port.in.ListDbVendorsUseCase;
import com.schemafy.core.erd.vendor.domain.DbVendorSummary;
import com.schemafy.core.mcp.application.port.in.GetMcpTokenUseCase;
import com.schemafy.core.mcp.domain.McpScope;
import com.schemafy.core.mcp.domain.McpToken;
import com.schemafy.core.mcp.domain.McpTokenClaimSupport;
import com.schemafy.core.project.application.port.in.CreateProjectUseCase;
import com.schemafy.core.project.application.port.in.CreateWorkspaceCommand;
import com.schemafy.core.project.application.port.in.CreateWorkspaceUseCase;
import com.schemafy.core.project.application.port.in.GetMySharedProjectsQuery;
import com.schemafy.core.project.application.port.in.GetMySharedProjectsUseCase;
import com.schemafy.core.project.application.port.in.GetProjectMembersQuery;
import com.schemafy.core.project.application.port.in.GetProjectMembersUseCase;
import com.schemafy.core.project.application.port.in.GetProjectQuery;
import com.schemafy.core.project.application.port.in.GetProjectShareLinkQuery;
import com.schemafy.core.project.application.port.in.GetProjectShareLinkUseCase;
import com.schemafy.core.project.application.port.in.GetProjectUseCase;
import com.schemafy.core.project.application.port.in.GetProjectsQuery;
import com.schemafy.core.project.application.port.in.GetProjectsUseCase;
import com.schemafy.core.project.application.port.in.GetWorkspaceMembersQuery;
import com.schemafy.core.project.application.port.in.GetWorkspaceMembersUseCase;
import com.schemafy.core.project.application.port.in.GetWorkspaceQuery;
import com.schemafy.core.project.application.port.in.GetWorkspaceUseCase;
import com.schemafy.core.project.application.port.in.GetWorkspacesQuery;
import com.schemafy.core.project.application.port.in.GetWorkspacesUseCase;
import com.schemafy.core.project.application.port.in.ProjectDetail;
import com.schemafy.core.project.application.port.in.ProjectSummary;
import com.schemafy.core.project.application.port.in.UpdateProjectShareLinkCommand;
import com.schemafy.core.project.application.port.in.UpdateProjectShareLinkUseCase;
import com.schemafy.core.project.application.port.in.WorkspaceDetail;
import com.schemafy.core.project.domain.Project;
import com.schemafy.core.project.domain.ProjectMember;
import com.schemafy.core.project.domain.ProjectRole;
import com.schemafy.core.project.domain.ShareLink;
import com.schemafy.core.project.domain.Workspace;
import com.schemafy.core.project.domain.WorkspaceMember;
import com.schemafy.core.project.domain.WorkspaceRole;
import com.schemafy.core.project.domain.exception.ProjectErrorCode;
import com.schemafy.core.user.application.port.in.GetUserByIdQuery;
import com.schemafy.core.user.application.port.in.GetUserByIdUseCase;
import com.schemafy.core.user.application.port.in.UserProfileResult;
import com.schemafy.core.user.domain.User;
import com.schemafy.mcp.common.security.McpRateLimiter;
import com.schemafy.mcp.common.security.McpSecurityAuditLogger;
import com.schemafy.mcp.common.security.McpSecurityProperties;
import com.schemafy.mcp.common.security.McpTokenRevocationCache;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;
import static org.mockito.Mockito.never;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = "spring.main.allow-bean-definition-overriding=true")
@AutoConfigureWebTestClient
@ActiveProfiles("test")
@Import(SchemafyResourceIntegrationTest.TestResourceConfiguration.class)
@Execution(ExecutionMode.SAME_THREAD)
class SchemafyResourceIntegrationTest {

  @MockitoBean
  McpSecurityAuditLogger auditLogger;

  @MockitoBean
  ChangeColumnNameUseCase changeColumnNameUseCase;

  @Autowired
  WebTestClient webTestClient;

  @Autowired
  McpSecurityProperties properties;

  @Autowired
  TestReadUseCases readUseCases;

  @MockitoBean
  CreateWorkspaceUseCase createWorkspaceUseCase;

  @MockitoBean
  CreateProjectUseCase createProjectUseCase;

  @MockitoBean
  CreateColumnUseCase createColumnUseCase;

  @MockitoBean
  ErdStateSyncPublisher stateSyncPublisher;

  @MockitoBean
  CreateMemoCommentUseCase createMemoCommentUseCase;

  @MockitoBean
  UpdateProjectShareLinkUseCase updateProjectShareLinkUseCase;

  @MockitoBean
  GetMcpTokenUseCase getMcpTokenUseCase;

  @MockitoBean
  GetProjectShareLinkUseCase getProjectShareLinkUseCase;

  @MockitoBean
  DeleteSchemaUseCase deleteSchemaUseCase;

  @MockitoBean
  DeleteTableUseCase deleteTableUseCase;

  TestTokenFactory tokenFactory;

  @BeforeEach
  void setUp() {
    tokenFactory = new TestTokenFactory(properties);
    given(getMcpTokenUseCase.getMcpToken(any())).willAnswer(invocation -> {
      Instant now = Instant.now();
      return Mono.just(McpToken.issue("token-1", "user-1", tokenFactory.lastScope(),
          now.minusSeconds(60), now.plusSeconds(3600)));
    });
    given(stateSyncPublisher.publishMutation(any(), any())).willReturn(Mono.empty());
    readUseCases.reset();
  }

  @Test
  @DisplayName("MCP resources/list와 resources/templates/list가 read-only resource surface를 노출한다")
  void listsResourcesAndTemplates() {
    String sessionId = initialize(tokenFactory.validToken());

    String tools = mcp(sessionId, tokenFactory.validToken(), "tools-1",
        "tools/list", Map.of());
    assertThat(tools)
        .contains("schemafy_list_workspaces")
        .contains(
            "Use first when the user asks about their Schemafy workspaces, projects, schemas, ERDs, or permissions")
        .contains("schemafy_list_projects")
        .contains("Use after schemafy_list_workspaces when a workspaceId is known")
        .contains("schemafy_list_schemas")
        .contains("Use after schemafy_list_schemas when a schemaId is known to enumerate ERD tables")
        .contains("schemafy_get_schema")
        .contains("schemafy_create_workspace")
        .contains("schemafy_create_column")
        .contains("schemafy_update_memo_comment")
        .contains("\"maxLength\":255")
        .contains("\"maxLength\":1000")
        .contains("Zero-based page number. Defaults to 0.")
        .contains("Page size from 1 to 100. Defaults to 100.")
        .contains("readOnlyHint")
        .doesNotContain("schemafy_read_resource");

    String resources = mcp(sessionId, tokenFactory.validToken(), "resources-1",
        "resources/list", Map.of());
    assertThat(resources)
        .contains("schemafy://me")
        .contains("schemafy://vendors")
        .contains("schemafy://workspaces")
        .contains("schemafy://projects/shared/me");

    String templates = mcp(sessionId, tokenFactory.validToken(), "templates-1",
        "resources/templates/list", Map.of());
    assertThat(templates)
        .contains("schemafy://workspaces?page={page}&size={size}")
        .contains("schemafy://workspaces/{workspaceId}/projects")
        .contains("schemafy://workspaces/{workspaceId}/projects?page={page}&size={size}")
        .contains("schemafy://projects/{projectId}/schemas")
        .contains("schemafy://tables/{tableId}/columns")
        .contains("schemafy://memos/{memoId}/comments")
        .doesNotContain("schemafy://schemas/{schemaId}/snapshot")
        .doesNotContain("schemafy://tables/{tableId}/snapshot");
  }

  @Test
  @DisplayName("tools/list는 기존 값을 덮어쓰는 write tool만 destructive로 표기한다")
  void marksOverwritingWriteToolsAsDestructive() {
    String token = tokenFactory.validToken();
    String sessionId = initialize(token);

    String tools = mcp(sessionId, token, "tools-2", "tools/list", Map.of());

    assertThat(destructiveHint(tools, "schemafy_list_workspaces")).isFalse();
    assertThat(destructiveHint(tools, "schemafy_create_workspace")).isFalse();
    assertThat(destructiveHint(tools, "schemafy_create_memo")).isFalse();
    assertThat(destructiveHint(tools, "schemafy_create_memo_comment")).isFalse();
    assertThat(destructiveHint(tools, "schemafy_update_workspace")).isTrue();
    assertThat(destructiveHint(tools, "schemafy_update_project")).isTrue();
    assertThat(destructiveHint(tools, "schemafy_rename_schema")).isTrue();
    assertThat(destructiveHint(tools, "schemafy_rename_table")).isTrue();
    assertThat(destructiveHint(tools, "schemafy_rename_column")).isTrue();
    assertThat(destructiveHint(tools, "schemafy_move_memo")).isTrue();
    assertThat(destructiveHint(tools, "schemafy_update_memo_comment")).isTrue();
    assertThat(tools)
        .contains("schemafy_delete_schema")
        .contains("schemafy_create_workspace_invitation")
        .contains("schemafy_update_project_member_role")
        .contains("schemafy_update_project_share_link")
        .contains("schemafy_get_project_share_link")
        .doesNotContain("schemafy_create_share_link", "schemafy_list_share_links",
            "schemafy_get_share_link", "schemafy_revoke_share_link", "schemafy_delete_share_link")
        .contains("schemafy_list_project_presence")
        .contains("confirmed")
        .contains("Must be true to confirm this high-risk operation.");
  }

  @Test
  @DisplayName("schemafy://me와 workspace project 리소스를 읽을 수 있다")
  void readsResources() {
    String token = tokenFactory.validToken();
    String sessionId = initialize(token);

    String me = readResource(sessionId, token, "schemafy://me");
    assertThat(me)
        .contains("schemafy://me")
        .contains("\\\"userId\\\":\\\"user-1\\\"")
        .contains("\\\"mcp\\\"");

    readResource(sessionId, token, "schemafy://workspaces?page=2&size=25");
    assertThat(readUseCases.lastWorkspacesQuery.get().page()).isEqualTo(2);
    assertThat(readUseCases.lastWorkspacesQuery.get().size()).isEqualTo(25);

    String projects = readResource(sessionId, token,
        "schemafy://workspaces/workspace-1/projects?page=3&size=20");
    assertThat(projects)
        .contains("schemafy://workspaces/workspace-1/projects?page=3&size=20")
        .contains("project-1")
        .contains("Orders");
    assertThat(readUseCases.lastWorkspaceProjectsQuery.get().requesterId())
        .isEqualTo("user-1");
    assertThat(readUseCases.lastWorkspaceProjectsQuery.get().page()).isEqualTo(3);
    assertThat(readUseCases.lastWorkspaceProjectsQuery.get().size()).isEqualTo(20);
  }

  @Test
  @DisplayName("resource URI template의 필수 ID가 blank면 UseCase 호출 전에 거부한다")
  void rejectsBlankResourceTemplateVariable() {
    String token = tokenFactory.validToken();
    String sessionId = initialize(token);

    String response = readResource(sessionId, token, "schemafy://schemas/   ");

    assertThat(response)
        .contains("\"error\"")
        .contains("schemaId is required")
        .doesNotContain("schema-1");
  }

  @Test
  @DisplayName("에이전트가 MCP tool로 각 조회 UseCase를 호출할 수 있다")
  void callsReadOnlyResourceTools() {
    String token = tokenFactory.validToken();
    String sessionId = initialize(token);

    String workspaces = callTool(sessionId, token, "schemafy_list_workspaces",
        Map.of("page", 1, "size", 30));
    assertThat(workspaces)
        .contains("workspace-1")
        .contains("Main Workspace")
        .doesNotContain("\"isError\":true");
    assertThat(readUseCases.lastWorkspacesQuery.get().page()).isEqualTo(1);
    assertThat(readUseCases.lastWorkspacesQuery.get().size()).isEqualTo(30);

    String deniedWrite = callTool(sessionId, token, "schemafy_create_workspace",
        Map.of("name", "Denied workspace"));
    assertThat(deniedWrite)
        .contains("\"isError\":true")
        .contains("MCP token scope is insufficient");

    String projects = callTool(sessionId, token, "schemafy_list_projects",
        Map.of("workspaceId", "workspace-1", "page", 4, "size", 15));
    assertThat(projects)
        .contains("project-1")
        .contains("Orders")
        .doesNotContain("\"isError\":true");
    assertThat(readUseCases.lastWorkspaceProjectsQuery.get().requesterId())
        .isEqualTo("user-1");
    assertThat(readUseCases.lastWorkspaceProjectsQuery.get().page()).isEqualTo(4);
    assertThat(readUseCases.lastWorkspaceProjectsQuery.get().size()).isEqualTo(15);

    String schemas = callTool(sessionId, token, "schemafy_list_schemas",
        Map.of("projectId", "project-1"));
    assertThat(schemas)
        .contains("schema-1")
        .contains("commerce")
        .doesNotContain("\"isError\":true");

    String schema = callTool(sessionId, token, "schemafy_get_schema",
        Map.of("schemaId", "schema-1"));
    assertThat(schema)
        .contains("schema-1")
        .contains("commerce")
        .doesNotContain("\"isError\":true");
  }

  @Test
  @DisplayName("고위험 MCP 도구는 confirmed=true 없이는 Core UseCase를 호출하지 않는다")
  void rejectsHighRiskToolWithoutConfirmation() {
    String token = tokenFactory.tokenWithScopes(McpScope.WORKSPACE_WRITE.value());
    String sessionId = initialize(token);

    String response = callTool(sessionId, token, "schemafy_delete_project",
        Map.of("projectId", "project-1"));

    assertThat(response)
        .contains("\"isError\":true")
        .contains("confirmed must be true")
        .doesNotContain("Schemafy MCP tool call failed");
  }

  @Test
  @DisplayName("workspace write scope는 인증된 requester를 command에 전달해 management mutation을 수행한다")
  void callsWorkspaceWriteToolWithAuthenticatedRequester() {
    String token = tokenFactory.tokenWithScopes(McpScope.WORKSPACE_WRITE.value());
    WorkspaceDetail result = new WorkspaceDetail(
        Workspace.create("workspace-created", "Created workspace", "Created by MCP"), 1L,
        WorkspaceRole.ADMIN.name());
    given(createWorkspaceUseCase.createWorkspace(any())).willReturn(Mono.just(result));
    String sessionId = initialize(token);

    String response = callTool(sessionId, token, "schemafy_create_workspace",
        Map.of("name", "Created workspace", "description", "Created by MCP"));

    assertThat(response)
        .contains("workspace-created")
        .doesNotContain("\"isError\":true");
    ArgumentCaptor<CreateWorkspaceCommand> command = ArgumentCaptor.forClass(CreateWorkspaceCommand.class);
    then(createWorkspaceUseCase).should().createWorkspace(command.capture());
    then(auditLogger).should().writeToolSucceeded(any(), eq("schemafy_create_workspace"), eq("workspace-created"), eq(
        false));
    assertThat(command.getValue())
        .extracting(CreateWorkspaceCommand::name, CreateWorkspaceCommand::description,
            CreateWorkspaceCommand::requesterId)
        .containsExactly("Created workspace", "Created by MCP", "user-1");
  }

  @Test
  @DisplayName("ERD write scope는 column JSON 입력을 core command로 변환한다")
  void callsErdWriteToolWithValidatedColumnArguments() {
    String token = tokenFactory.tokenWithScopes(McpScope.ERD_WRITE.value());
    CommittedErdOperation operation = new CommittedErdOperation(
        "operation-created", "client-operation-created", 3L, ErdOperationDerivationKind.ORIGINAL);
    given(createColumnUseCase.createColumn(any())).willReturn(Mono.just(new MutationResult<>(
        new CreateColumnResult("column-created", "code", "VARCHAR", null, 1, false,
            null, null, "MCP column"), Set.of("table-1"), operation, null, false)));
    given(stateSyncPublisher.publishMutation(any(), any())).willReturn(Mono.empty());
    String sessionId = initialize(token);

    String response = callTool(sessionId, token, "schemafy_create_column", Map.of(
        "tableId", "table-1", "name", "code", "dataType", "VARCHAR", "length", 32,
        "comment", "MCP column", "values", List.of("A", "B")));

    assertThat(response)
        .contains("column-created")
        .doesNotContain("\"isError\":true");
    ArgumentCaptor<CreateColumnCommand> command = ArgumentCaptor.forClass(CreateColumnCommand.class);
    then(createColumnUseCase).should().createColumn(command.capture());
    assertThat(command.getValue())
        .extracting(CreateColumnCommand::tableId, CreateColumnCommand::name,
            CreateColumnCommand::dataType, CreateColumnCommand::length,
            CreateColumnCommand::comment, CreateColumnCommand::values)
        .containsExactly("table-1", "code", "VARCHAR", 32, "MCP column", List.of("A", "B"));
    then(stateSyncPublisher).should().publishMutation(Set.of("table-1"), operation);
    then(auditLogger).should().writeToolSucceeded(any(), eq("schemafy_create_column"), eq("table-1"), eq(false));
  }

  @Test
  @DisplayName("ERD no-op은 응답과 감사 로그에 유지된다")
  void auditsErdNoOp() {
    String token = tokenFactory.tokenWithScopes(McpScope.ERD_WRITE.value());
    given(changeColumnNameUseCase.changeColumnName(any())).willReturn(Mono.just(MutationResult.<Void>noop(null)));
    given(stateSyncPublisher.publishMutation(any(), any())).willReturn(Mono.empty());

    String response = callTool(initialize(token), token, "schemafy_rename_column",
        Map.of("columnId", "column-1", "newName", "code"));

    assertThat(response).contains("noOp").doesNotContain("\"isError\":true");
    then(auditLogger).should().writeToolSucceeded(any(), eq("schemafy_rename_column"), eq("column-1"), eq(true));
  }

  @Test
  @DisplayName("memo write scope는 JSON actor 없이 인증된 사용자를 comment author로 사용한다")
  void callsMemoWriteToolWithAuthenticatedAuthor() {
    String token = tokenFactory.tokenWithScopes(McpScope.MEMO_WRITE.value());
    Instant now = Instant.parse("2026-01-01T00:00:00Z");
    given(createMemoCommentUseCase.createMemoComment(any())).willReturn(Mono.just(
        new MemoComment("memo-comment-created", "memo-1", "user-1", "MCP note", now, now, null)));
    String sessionId = initialize(token);

    String response = callTool(sessionId, token, "schemafy_create_memo_comment",
        Map.of("memoId", "memo-1", "body", "MCP note"));

    assertThat(response)
        .contains("memo-comment-created")
        .doesNotContain("\"isError\":true");
    ArgumentCaptor<CreateMemoCommentCommand> command = ArgumentCaptor.forClass(
        CreateMemoCommentCommand.class);
    then(createMemoCommentUseCase).should().createMemoComment(command.capture());
    then(auditLogger).should().writeToolSucceeded(any(), eq("schemafy_create_memo_comment"), eq("memo-1"), eq(false));
    assertThat(command.getValue())
        .extracting(CreateMemoCommentCommand::memoId, CreateMemoCommentCommand::body,
            CreateMemoCommentCommand::authorId)
        .containsExactly("memo-1", "MCP note", "user-1");
  }

  @Test
  @DisplayName("share-link 활성화 URL은 API가 사용하는 기본 v1.0 경로를 사용한다")
  void enablesShareLinkWithDefaultApiVersion() {
    String token = tokenFactory.tokenWithScopes(McpScope.SHARE_LINK_WRITE.value());
    given(updateProjectShareLinkUseCase.updateProjectShareLink(any()))
        .willReturn(Mono.just(ShareLink.create("share-link-1", "project-1", "0123456789abcdef0123456789abcdef")));
    String sessionId = initialize(token);

    String response = callTool(sessionId, token, "schemafy_update_project_share_link",
        Map.of("projectId", "project-1", "isActive", true, "confirmed", true));

    assertThat(response)
        .contains("/public/api/v1.0/share/0123456789abcdef0123456789abcdef")
        .doesNotContain("/public/api/v1/share/0123456789abcdef0123456789abcdef")
        .doesNotContain("\"isError\":true");
  }

  @Test
  @DisplayName("share-link 조회는 인증된 사용자로 호출하고 code와 URL을 숨긴다")
  void readsShareLinkWithoutExposingUrl() {
    String token = tokenFactory.tokenWithScopes(McpScope.SHARE_LINK_READ.value());
    given(getProjectShareLinkUseCase.getProjectShareLink(any())).willReturn(Mono.just(
        ShareLink.create("share-link-1", "project-1", "0123456789abcdef0123456789abcdef")));

    String response = callTool(initialize(token), token, "schemafy_get_project_share_link",
        Map.of("projectId", "project-1", "userId", "forged-user"));

    assertThat(response).contains("isActive", "share-link-1")
        .doesNotContain("0123456789abcdef0123456789abcdef", "publicUrl", "\"isError\":true");
    then(getProjectShareLinkUseCase).should().getProjectShareLink(new GetProjectShareLinkQuery("project-1", "user-1"));
  }

  @Test
  @DisplayName("share-link 비활성화는 인증된 사용자로 호출하고 URL을 숨긴다")
  void disablesShareLinkWithoutExposingUrl() {
    String token = tokenFactory.tokenWithScopes(McpScope.SHARE_LINK_WRITE.value());
    ShareLink link = ShareLink.create("share-link-1", "project-1", "0123456789abcdef0123456789abcdef");
    link.deactivate();
    given(updateProjectShareLinkUseCase.updateProjectShareLink(any())).willReturn(Mono.just(link));

    String response = callTool(initialize(token), token, "schemafy_update_project_share_link",
        Map.of("projectId", "project-1", "isActive", false, "confirmed", true, "userId", "forged-user"));

    assertThat(response).contains("isActive", "false")
        .doesNotContain("0123456789abcdef0123456789abcdef", "publicUrl", "\"isError\":true");
    then(updateProjectShareLinkUseCase).should().updateProjectShareLink(
        new UpdateProjectShareLinkCommand("project-1", false, "user-1"));
  }

  @Test
  @DisplayName("share-link 미생성 상태의 조회와 OFF 요청은 비활성 응답을 반환한다")
  void returnsInactiveWhenShareLinkDoesNotExist() {
    String token = tokenFactory.tokenWithScopes(McpScope.SHARE_LINK_READ.value(), McpScope.SHARE_LINK_WRITE.value());
    given(getProjectShareLinkUseCase.getProjectShareLink(any())).willReturn(Mono.empty());
    given(updateProjectShareLinkUseCase.updateProjectShareLink(any())).willReturn(Mono.empty());
    String session = initialize(token);

    String read = callTool(session, token, "schemafy_get_project_share_link", Map.of("projectId", "project-1"));
    String update = callTool(session, token, "schemafy_update_project_share_link",
        Map.of("projectId", "project-1", "isActive", false, "confirmed", true));

    for (String response : List.of(read, update)) {
      assertThat(response).contains("isActive", "false").doesNotContain("publicUrl", "\"isError\":true");
    }
  }

  @Test
  @DisplayName("share-link 변경은 boolean isActive와 명시적인 확인을 요구한다")
  void rejectsInvalidShareLinkUpdateArguments() {
    String token = tokenFactory.tokenWithScopes(McpScope.SHARE_LINK_WRITE.value());
    String session = initialize(token);
    for (Map<String, Object> arguments : List.<Map<String, Object>>of(
        Map.of("projectId", "project-1", "confirmed", true),
        Map.of("projectId", "project-1", "isActive", "false", "confirmed", true),
        Map.of("projectId", "project-1", "isActive", true),
        Map.of("projectId", "project-1", "isActive", true, "confirmed", false))) {
      assertThat(callTool(session, token, "schemafy_update_project_share_link", arguments))
          .contains("\"isError\":true");
    }
    then(updateProjectShareLinkUseCase).shouldHaveNoInteractions();
  }

  @Test
  @DisplayName("share-link read scope로는 공개 링크를 활성화할 수 없다")
  void rejectsShareLinkUpdateWithReadScope() {
    String token = tokenFactory.tokenWithScopes(McpScope.SHARE_LINK_READ.value());
    String response = callTool(initialize(token), token, "schemafy_update_project_share_link",
        Map.of("projectId", "project-1", "isActive", true, "confirmed", true));

    assertThat(response).contains("\"isError\":true");
    then(updateProjectShareLinkUseCase).shouldHaveNoInteractions();
  }

  @Test
  @DisplayName("invalid numeric write argument은 core use case 호출 전에 MCP tool error로 반환한다")
  void rejectsInvalidWriteArgumentBeforeCallingUseCase() {
    String token = tokenFactory.tokenWithScopes(McpScope.WORKSPACE_WRITE.value());
    String sessionId = initialize(token);

    String response = callTool(sessionId, token, "schemafy_create_project", Map.of(
        "workspaceId", "workspace-1", "dbVendorId", 0, "name", "Invalid project"));

    assertThat(response)
        .contains("\"isError\":true")
        .contains("dbVendorId must be a positive integer");
    then(createProjectUseCase).shouldHaveNoInteractions();
  }

  @Test
  @DisplayName("share-link read의 필수 인자 오류는 구조화된 MCP tool error로 반환한다")
  void returnsStructuredErrorsForMalformedShareLinkReadArguments() {
    String token = tokenFactory.tokenWithScopes(McpScope.SHARE_LINK_READ.value());
    String sessionId = initialize(token);

    String missingProjectId = callTool(sessionId, token, "schemafy_get_project_share_link", Map.of());
    String wrongProjectIdType = callTool(sessionId, token, "schemafy_get_project_share_link", Map.of(
        "projectId", 123));

    assertThat(missingProjectId)
        .contains("\"isError\":true")
        .contains("projectId is required");
    assertThat(wrongProjectIdType)
        .contains("\"isError\":true")
        .contains("projectId is required");
    then(getProjectShareLinkUseCase).shouldHaveNoInteractions();
  }

  @Test
  @DisplayName("ERD context 조회 오류가 발생해도 schema 삭제는 수행하고 이벤트는 생략한다")
  void deletesSchemaWhenErdContextResolutionFails() {
    String token = tokenFactory.tokenWithScopes(McpScope.ERD_WRITE.value());
    String sessionId = initialize(token);
    given(stateSyncPublisher.resolveFromSchemaId("schema-1"))
        .willReturn(Mono.error(new IllegalStateException("redis unavailable")));
    given(deleteSchemaUseCase.deleteSchema(any()))
        .willReturn(Mono.just(MutationResult.empty(null)));

    String response = callTool(sessionId, token, "schemafy_delete_schema", Map.of(
        "schemaId", "schema-1", "confirmed", true));

    assertThat(response)
        .doesNotContain("\"isError\":true");
    then(deleteSchemaUseCase).should().deleteSchema(any());
    then(stateSyncPublisher).should().resolveFromSchemaId("schema-1");
    then(stateSyncPublisher).should(never()).publishDeletedWithContext(any(), any(), any());
  }

  @Test
  @DisplayName("schema context가 비어 있으면 schema 삭제를 NOT_FOUND로 거부한다")
  void rejectsSchemaDeleteWhenErdContextIsMissing() {
    String token = tokenFactory.tokenWithScopes(McpScope.ERD_WRITE.value());
    String sessionId = initialize(token);
    given(stateSyncPublisher.resolveFromSchemaId("schema-1"))
        .willReturn(Mono.empty());

    String response = callTool(sessionId, token, "schemafy_delete_schema", Map.of(
        "schemaId", "schema-1", "confirmed", true));

    assertThat(response)
        .contains("\"isError\":true")
        .contains("Schema not found: schema-1");
    then(deleteSchemaUseCase).shouldHaveNoInteractions();
  }

  @Test
  @DisplayName("ERD context 조회 오류가 발생해도 table 삭제는 수행하고 이벤트는 생략한다")
  void deletesTableWhenErdContextResolutionFails() {
    String token = tokenFactory.tokenWithScopes(McpScope.ERD_WRITE.value());
    String sessionId = initialize(token);
    given(stateSyncPublisher.resolveFromTableId("table-1"))
        .willReturn(Mono.error(new IllegalStateException("redis unavailable")));
    given(deleteTableUseCase.deleteTable(any()))
        .willReturn(Mono.just(MutationResult.empty(null)));

    String response = callTool(sessionId, token, "schemafy_delete_table", Map.of(
        "tableId", "table-1", "confirmed", true));

    assertThat(response)
        .doesNotContain("\"isError\":true");
    then(deleteTableUseCase).should().deleteTable(any());
    then(stateSyncPublisher).should().resolveFromTableId("table-1");
    then(stateSyncPublisher).should(never()).publishActiveWithContext(any(), any(), any());
  }

  @Test
  @DisplayName("table context가 비어 있으면 table 삭제를 NOT_FOUND로 거부한다")
  void rejectsTableDeleteWhenErdContextIsMissing() {
    String token = tokenFactory.tokenWithScopes(McpScope.ERD_WRITE.value());
    String sessionId = initialize(token);
    given(stateSyncPublisher.resolveFromTableId("table-1"))
        .willReturn(Mono.empty());

    String response = callTool(sessionId, token, "schemafy_delete_table", Map.of(
        "tableId", "table-1", "confirmed", true));

    assertThat(response)
        .contains("\"isError\":true")
        .contains("Table not found: table-1");
    then(deleteTableUseCase).shouldHaveNoInteractions();
  }

  @Test
  @DisplayName("project membership 거부는 MCP resources/read 오류로 반환된다")
  void deniesProjectReadWhenMembershipFails() {
    String token = tokenFactory.validToken();
    String sessionId = initialize(token);

    String response = readResource(sessionId, token,
        "schemafy://projects/project-denied");

    assertThat(response)
        .contains("\"error\"")
        .contains("ACCESS_DENIED");
    assertThat(readUseCases.lastProjectQuery.get().requesterId()).isEqualTo("user-1");
  }

  @Test
  @DisplayName("예상하지 못한 조회 오류는 내부 메시지를 노출하지 않는다")
  void sanitizesUnexpectedReadFailures() {
    String token = tokenFactory.validToken();
    String sessionId = initialize(token);

    String toolResponse = callTool(sessionId, token, "schemafy_get_project",
        Map.of("projectId", "project-failure"));
    assertThat(toolResponse)
        .contains("Schemafy MCP tool call failed")
        .contains("\"isError\":true")
        .doesNotContain("internal database host");

    String resourceResponse = readResource(sessionId, token,
        "schemafy://projects/project-failure");
    assertThat(resourceResponse)
        .contains("Schemafy MCP resource read failed")
        .doesNotContain("internal database host");
  }

  @Test
  @DisplayName("MCP scope가 부족한 토큰은 resources/read 요청도 거부된다")
  void rejectsResourceReadWithoutRequiredScope() {
    String sessionId = initialize(tokenFactory.validToken());

    webTestClient.post()
        .uri("/mcp")
        .header(HttpHeaders.AUTHORIZATION, "Bearer " + tokenFactory.tokenWithoutRequiredScope())
        .header("Mcp-Session-Id", sessionId)
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON, MediaType.TEXT_EVENT_STREAM)
        .bodyValue(Map.of(
            "jsonrpc", "2.0",
            "id", "read-without-scope",
            "method", "resources/read",
            "params", Map.of("uri", "schemafy://me")))
        .exchange()
        .expectStatus().isForbidden()
        .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
        .expectBody()
        .jsonPath("$.reason").isEqualTo("MCP_INSUFFICIENT_SCOPE")
        .jsonPath("$.status").isEqualTo(403)
        .jsonPath("$.instance").isEqualTo("/mcp");
  }

  private String initialize(String token) {
    EntityExchangeResult<byte[]> result = webTestClient.post()
        .uri("/mcp")
        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON, MediaType.TEXT_EVENT_STREAM)
        .bodyValue(Map.of(
            "jsonrpc", "2.0",
            "id", "init-1",
            "method", "initialize",
            "params", Map.of(
                "protocolVersion", "2024-11-05",
                "capabilities", Map.of(),
                "clientInfo", Map.of(
                    "name", "schemafy-resource-test-client",
                    "version", "0.0.1"))))
        .exchange()
        .expectStatus().isOk()
        .expectHeader().exists("Mcp-Session-Id")
        .expectBody()
        .returnResult();

    assertThat(new String(result.getResponseBody(), StandardCharsets.UTF_8))
        .contains("Schemafy MCP exposes authenticated read access")
        .contains("schemafy_list_workspaces");

    return result.getResponseHeaders().getFirst("Mcp-Session-Id");
  }

  private String readResource(String sessionId, String token, String uri) {
    return mcp(sessionId, token, "read-" + uri, "resources/read",
        Map.of("uri", uri));
  }

  private String callTool(
      String sessionId,
      String token,
      String name,
      Map<String, Object> arguments) {
    return mcp(sessionId, token, "call-" + name, "tools/call",
        Map.of(
            "name", name,
            "arguments", arguments));
  }

  private boolean destructiveHint(String toolsResponse, String toolName) {
    int toolIndex = toolsResponse.indexOf("\"name\":\"" + toolName + "\"");
    assertThat(toolIndex).as("tool %s is listed", toolName).isNotNegative();
    int hintIndex = toolsResponse.indexOf("\"destructiveHint\":", toolIndex);
    assertThat(hintIndex).as("tool %s exposes destructiveHint", toolName).isNotNegative();
    return toolsResponse.startsWith("\"destructiveHint\":true", hintIndex);
  }

  private String mcp(
      String sessionId,
      String token,
      String id,
      String method,
      Map<String, Object> params) {
    EntityExchangeResult<byte[]> result = webTestClient.post()
        .uri("/mcp")
        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token)
        .header("Mcp-Session-Id", sessionId)
        .contentType(MediaType.APPLICATION_JSON)
        .accept(MediaType.APPLICATION_JSON, MediaType.TEXT_EVENT_STREAM)
        .bodyValue(Map.of(
            "jsonrpc", "2.0",
            "id", id,
            "method", method,
            "params", params))
        .exchange()
        .expectStatus().isOk()
        .expectBody()
        .returnResult();
    return new String(result.getResponseBody(), StandardCharsets.UTF_8);
  }

  static class TestResourceConfiguration {

    @Bean
    @Primary
    McpTokenRevocationCache tokenRevocationCache() {
      return tokenId -> Mono.just(false);
    }

    @Bean
    @Primary
    GetUserByIdUseCase getUserByIdUseCase() {
      return new GetUserByIdUseCase() {

        @Override
        public Mono<User> getUserById(GetUserByIdQuery query) {
          return "user-1".equals(query.userId())
              ? Mono.just(User.signUp("user-1", "user-1@example.com", "Test User", "encoded"))
              : Mono.empty();
        }

        @Override
        public Mono<UserProfileResult> getProfileById(GetUserByIdQuery query) {
          return Mono.error(new UnsupportedOperationException());
        }

      };
    }

    @Bean
    @Primary
    McpRateLimiter rateLimiter() {
      return claims -> Mono.just(true);
    }

    @Bean
    @Primary
    TestReadUseCases testReadUseCases() {
      return new TestReadUseCases();
    }

  }

  static class TestReadUseCases implements
      GetWorkspacesUseCase,
      GetWorkspaceUseCase,
      GetWorkspaceMembersUseCase,
      GetProjectsUseCase,
      GetProjectUseCase,
      GetProjectMembersUseCase,
      GetMySharedProjectsUseCase,
      ListDbVendorsUseCase,
      GetSchemasByProjectIdUseCase,
      GetSchemaUseCase,
      GetTablesBySchemaIdUseCase,
      GetTableUseCase,
      GetColumnsByTableIdUseCase,
      GetIndexesByTableIdUseCase,
      GetConstraintsByTableIdUseCase,
      GetRelationshipsByTableIdUseCase,
      GetMemosBySchemaIdUseCase,
      GetMemoUseCase,
      GetMemoCommentsUseCase {

    private final AtomicReference<GetWorkspacesQuery> lastWorkspacesQuery = new AtomicReference<>();
    private final AtomicReference<GetProjectsQuery> lastWorkspaceProjectsQuery = new AtomicReference<>();
    private final AtomicReference<GetProjectQuery> lastProjectQuery = new AtomicReference<>();

    void reset() {
      lastWorkspacesQuery.set(null);
      lastWorkspaceProjectsQuery.set(null);
      lastProjectQuery.set(null);
    }

    @Override
    public Mono<PageResult<Workspace>> getWorkspaces(GetWorkspacesQuery query) {
      lastWorkspacesQuery.set(query);
      return Mono.just(PageResult.of(List.of(workspace()), query.page(), query.size(), 1));
    }

    @Override
    public Mono<WorkspaceDetail> getWorkspace(GetWorkspaceQuery query) {
      return Mono.just(new WorkspaceDetail(workspace(), 1L, WorkspaceRole.ADMIN.name()));
    }

    @Override
    public Mono<PageResult<WorkspaceMember>> getWorkspaceMembers(
        GetWorkspaceMembersQuery query) {
      WorkspaceMember member = WorkspaceMember.create(
          "workspace-member-1", query.workspaceId(), query.requesterId(), WorkspaceRole.ADMIN);
      return Mono.just(PageResult.of(List.of(member), query.page(), query.size(), 1));
    }

    @Override
    public Mono<PageResult<ProjectSummary>> getProjects(GetProjectsQuery query) {
      lastWorkspaceProjectsQuery.set(query);
      ProjectSummary summary = new ProjectSummary(project(query.workspaceId()), ProjectRole.VIEWER);
      return Mono.just(PageResult.of(List.of(summary), query.page(), query.size(), 1));
    }

    @Override
    public Mono<ProjectDetail> getProject(GetProjectQuery query) {
      lastProjectQuery.set(query);
      if ("project-denied".equals(query.projectId())) {
        return Mono.error(new DomainException(ProjectErrorCode.ACCESS_DENIED));
      }
      if ("project-failure".equals(query.projectId())) {
        return Mono.error(new IllegalStateException("internal database host unavailable"));
      }
      return Mono.just(new ProjectDetail(project("workspace-1"), ProjectRole.VIEWER.name()));
    }

    @Override
    public Mono<PageResult<ProjectMember>> getProjectMembers(GetProjectMembersQuery query) {
      ProjectMember member = ProjectMember.create(
          "project-member-1", query.projectId(), query.requesterId(), ProjectRole.VIEWER);
      return Mono.just(PageResult.of(List.of(member), query.page(), query.size(), 1));
    }

    @Override
    public Mono<PageResult<ProjectSummary>> getMySharedProjects(
        GetMySharedProjectsQuery query) {
      ProjectSummary summary = new ProjectSummary(project("workspace-1"), ProjectRole.VIEWER);
      return Mono.just(PageResult.of(List.of(summary), query.page(), query.size(), 1));
    }

    @Override
    public Flux<DbVendorSummary> listDbVendors() {
      return Flux.just(new DbVendorSummary(1, "MySQL 8", "mysql", "8.0"));
    }

    @Override
    public Flux<Schema> getSchemasByProjectId(GetSchemasByProjectIdQuery query) {
      return Flux.just(schema(query.projectId()));
    }

    @Override
    public Mono<Schema> getSchema(GetSchemaQuery query) {
      return Mono.just(schema("project-1"));
    }

    @Override
    public Flux<Table> getTablesBySchemaId(GetTablesBySchemaIdQuery query) {
      return Flux.just(table(query.schemaId()));
    }

    @Override
    public Mono<Table> getTable(GetTableQuery query) {
      return Mono.just(table("schema-1"));
    }

    @Override
    public Mono<List<Column>> getColumnsByTableId(GetColumnsByTableIdQuery query) {
      return Mono.just(List.of(new Column(
          "column-1", query.tableId(), "id", "BIGINT", null, 1, true,
          null, null, "primary key")));
    }

    @Override
    public Mono<List<Index>> getIndexesByTableId(GetIndexesByTableIdQuery query) {
      return Mono.just(List.of(new Index(
          "index-1", query.tableId(), "idx_orders_id", IndexType.BTREE)));
    }

    @Override
    public Mono<List<Constraint>> getConstraintsByTableId(
        GetConstraintsByTableIdQuery query) {
      return Mono.just(List.of(new Constraint(
          "constraint-1", query.tableId(), "pk_orders", ConstraintKind.PRIMARY_KEY, null, null)));
    }

    @Override
    public Mono<List<Relationship>> getRelationshipsByTableId(
        GetRelationshipsByTableIdQuery query) {
      return Mono.just(List.of(new Relationship(
          "relationship-1", query.tableId(), "table-2", "fk_orders_customer",
          RelationshipKind.IDENTIFYING, Cardinality.ONE_TO_MANY, null)));
    }

    @Override
    public Flux<Memo> getMemosBySchemaId(GetMemosBySchemaIdQuery query) {
      return Flux.just(memo(query.schemaId()));
    }

    @Override
    public Mono<MemoDetail> getMemo(GetMemoQuery query) {
      Memo memo = memo("schema-1");
      MemoComment comment = comment(query.memoId());
      return Mono.just(new MemoDetail(memo, List.of(comment)));
    }

    @Override
    public Flux<MemoComment> getMemoComments(GetMemoCommentsQuery query) {
      return Flux.just(comment(query.memoId()));
    }

    private Workspace workspace() {
      return Workspace.create("workspace-1", "Main Workspace", "Primary workspace");
    }

    private Project project(String workspaceId) {
      return Project.create("project-1", workspaceId, 1, "Orders", "Order domain");
    }

    private Schema schema(String projectId) {
      return Schema.create("schema-1", projectId, "mysql", "commerce", null, null);
    }

    private Table table(String schemaId) {
      return new Table("table-1", schemaId, "orders", "utf8mb4", "utf8mb4_general_ci");
    }

    private Memo memo(String schemaId) {
      Instant now = Instant.parse("2026-01-01T00:00:00Z");
      return new Memo("memo-1", schemaId, "user-1", "{\"x\":1}", now, now, null);
    }

    private MemoComment comment(String memoId) {
      Instant now = Instant.parse("2026-01-01T00:00:00Z");
      return new MemoComment("memo-comment-1", memoId, "user-1", "Review note", now, now, null);
    }

  }

  static class TestTokenFactory {

    private final AtomicReference<String> lastScope = new AtomicReference<>();

    private final McpSecurityProperties properties;
    private final SecretKey secretKey;

    TestTokenFactory(McpSecurityProperties properties) {
      this.properties = properties;
      this.secretKey = Keys.hmacShaKeyFor(
          properties.getToken().getSecret().getBytes(StandardCharsets.UTF_8));
    }

    String validToken() {
      return token(properties.getToken().getRequiredScope());
    }

    String tokenWithScopes(String... scopes) {
      return token(properties.getToken().getRequiredScope() + " " + String.join(" ", scopes));
    }

    String tokenWithoutRequiredScope() {
      return token("schema:read");
    }

    String lastScope() {
      return lastScope.get();
    }

    private String token(String scope) {
      lastScope.set(scope);
      Instant now = Instant.now();
      return Jwts.builder()
          .id("token-1")
          .subject("user-1")
          .issuer(properties.getToken().getIssuer())
          .audience().add(properties.getToken().getAudience()).and()
          .issuedAt(Date.from(now.minusSeconds(60)))
          .expiration(Date.from(now.plusSeconds(3600)))
          .claim(McpTokenClaimSupport.TYPE, properties.getToken().getTokenType())
          .claim(McpTokenClaimSupport.SCOPE, scope)
          .signWith(secretKey)
          .compact();
    }

  }

}
