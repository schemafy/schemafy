package com.schemafy.api.project.controller;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.restdocs.AutoConfigureRestDocs;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.reactive.server.WebTestClient;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.schemafy.api.project.docs.PublicShareLinkApiSnippets;
import com.schemafy.api.testsupport.project.ProjectHttpTestSupport;
import com.schemafy.core.erd.schema.application.port.in.CreateSchemaCommand;
import com.schemafy.core.erd.schema.application.port.in.CreateSchemaUseCase;
import com.schemafy.core.erd.schema.domain.exception.SchemaErrorCode;
import com.schemafy.core.erd.table.application.port.in.CreateTableCommand;
import com.schemafy.core.erd.table.application.port.in.CreateTableUseCase;
import com.schemafy.core.project.application.access.ProjectAccessRequesterContext;
import com.schemafy.core.project.domain.Project;
import com.schemafy.core.project.domain.ProjectRole;
import com.schemafy.core.project.domain.ShareLink;
import com.schemafy.core.project.domain.exception.ProjectErrorCode;
import com.schemafy.core.project.domain.exception.ShareLinkErrorCode;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import static com.epages.restdocs.apispec.WebTestClientRestDocumentationWrapper.document;
import static org.assertj.core.api.Assertions.assertThat;

@ActiveProfiles("test")
@SpringBootTest
@AutoConfigureRestDocs
@AutoConfigureWebTestClient
@DisplayName("공유 링크 공개 ERD 조회 통합 테스트")
class PublicShareErdControllerTest extends ProjectHttpTestSupport {

  private static final String ERD_PATH = "/public/api/v1.0/share/{code}/erd";
  private static final String SNAPSHOTS_PATH = "/public/api/v1.0/share/{code}/schemas/{schemaId}/snapshots";
  private static final String MEMBER_API = "/api/v1.0";

  @Autowired
  private WebTestClient webTestClient;

  @Autowired
  private CreateSchemaUseCase createSchemaUseCase;

  @Autowired
  private CreateTableUseCase createTableUseCase;

  @Autowired
  private ObjectMapper objectMapper;

  private String adminId;
  private Project project;
  private ShareLink shareLink;

  @BeforeEach
  void setUp() {
    cleanupErd();
    cleanupProjectFixtures().block();
    adminId = createUser("admin@example.com", "Admin").id();
    project = createProjectOwnedByAdmin("Shared Project");
    shareLink = saveShareLink(project, "a");
  }

  @AfterEach
  void tearDown() {
    cleanupErd();
  }

  @Test
  @DisplayName("비로그인 사용자가 스키마 목록과 첫 스키마의 스냅샷을 조회한다")
  void readsInitialErdAnonymously() {
    String firstSchemaId = createSchema(project, "first");
    String secondSchemaId = createSchema(project, "second");
    String tableId = createTable(firstSchemaId, "users");
    createTable(secondSchemaId, "orders");

    webTestClient.get().uri(ERD_PATH, shareLink.getCode()).exchange()
        .expectStatus().isOk()
        .expectHeader().valueMatches("Cache-Control", ".*no-store.*")
        .expectBody()
        .consumeWith(document("public-share-erd",
            PublicShareLinkApiSnippets.accessByLinkPathParameters(),
            PublicShareLinkApiSnippets.accessByLinkResponseHeaders(),
            PublicShareLinkApiSnippets.sharedErdResponse()))
        .jsonPath("$.schemas.length()").isEqualTo(2)
        .jsonPath("$.schemas[0].id").isEqualTo(firstSchemaId)
        .jsonPath("$.schemas[1].id").isEqualTo(secondSchemaId)
        .jsonPath("$.initialSchemaId").isEqualTo(firstSchemaId)
        .jsonPath("$.initialSnapshot.snapshots.length()").isEqualTo(1)
        .jsonPath("$.initialSnapshot.snapshots.%s.table.name".formatted(tableId))
        .isEqualTo("users")
        .jsonPath("$.initialSnapshot.snapshots.%s.table.extra.position.x".formatted(tableId))
        .isEqualTo(100);
  }

  @Test
  @DisplayName("스키마가 없으면 빈 목록과 null 스냅샷을 반환한다")
  void returnsEmptyErdWithoutSchemas() {
    webTestClient.get().uri(ERD_PATH, shareLink.getCode()).exchange()
        .expectStatus().isOk()
        .expectBody(JsonNode.class)
        .value(body -> {
          assertThat(body.get("schemas")).isEmpty();
          assertThat(body.has("initialSchemaId")).isTrue();
          assertThat(body.get("initialSchemaId").isNull()).isTrue();
          assertThat(body.has("initialSnapshot")).isTrue();
          assertThat(body.get("initialSnapshot").isNull()).isTrue();
        });
  }

  @Test
  @DisplayName("선택한 스키마의 스냅샷을 조회한다")
  void readsSelectedSchemaSnapshots() {
    createSchema(project, "first");
    String secondSchemaId = createSchema(project, "second");
    String tableId = createTable(secondSchemaId, "orders");

    webTestClient.get().uri(SNAPSHOTS_PATH, shareLink.getCode(), secondSchemaId)
        .exchange()
        .expectStatus().isOk().expectBody()
        .consumeWith(document("public-share-schema-snapshots",
            PublicShareLinkApiSnippets.sharedSchemaSnapshotsPathParameters(),
            PublicShareLinkApiSnippets.accessByLinkResponseHeaders(),
            PublicShareLinkApiSnippets.sharedSchemaSnapshotsResponse()))
        .jsonPath("$.snapshots.%s.table.name".formatted(tableId))
        .isEqualTo("orders");
  }

  @Test
  @DisplayName("테이블이 없는 스키마는 빈 스냅샷을 반환한다")
  void returnsEmptySnapshotsWithoutTables() {
    String schemaId = createSchema(project, "empty");

    webTestClient.get().uri(SNAPSHOTS_PATH, shareLink.getCode(), schemaId)
        .exchange()
        .expectStatus().isOk().expectBody()
        .jsonPath("$.snapshots").isMap()
        .jsonPath("$.snapshots.length()").isEqualTo(0);
  }

  @Test
  @DisplayName("로그인한 비멤버와 유효하지 않은 토큰도 조회할 수 있다")
  void readsErdWithNonMemberOrInvalidToken() {
    String schemaId = createSchema(project, "main");
    createTable(schemaId, "users");
    String nonMemberToken = generateAccessToken(
        createUser("outsider@example.com", "Outsider").id());

    for (String token : new String[] { nonMemberToken, "invalid-token" }) {
      webTestClient.get().uri(ERD_PATH, shareLink.getCode())
          .header("Authorization", "Bearer " + token).exchange()
          .expectStatus().isOk().expectBody()
          .jsonPath("$.initialSchemaId").isEqualTo(schemaId);
      webTestClient.get().uri(SNAPSHOTS_PATH, shareLink.getCode(), schemaId)
          .header("Authorization", "Bearer " + token).exchange()
          .expectStatus().isOk();
    }
  }

  @Test
  @DisplayName("공유 조회는 비멤버에게 기존 조회·수정 API 권한을 주지 않는다")
  void doesNotGrantMemberApiAccess() {
    String schemaId = createSchema(project, "main");
    String token = generateAccessToken(
        createUser("outsider@example.com", "Outsider").id());

    webTestClient.get().uri(ERD_PATH, shareLink.getCode())
        .header("Authorization", "Bearer " + token).exchange()
        .expectStatus().isOk();

    webTestClient.get()
        .uri(MEMBER_API + "/schemas/{schemaId}/snapshots", schemaId)
        .header("Authorization", "Bearer " + token).exchange()
        .expectStatus().isForbidden().expectBody()
        .jsonPath("$.reason").isEqualTo(ProjectErrorCode.ACCESS_DENIED.code());
    webTestClient.patch()
        .uri(MEMBER_API + "/schemas/{schemaId}/name", schemaId)
        .header("Authorization", "Bearer " + token)
        .contentType(MediaType.APPLICATION_JSON)
        .bodyValue("{\"newName\":\"hacked\"}").exchange()
        .expectStatus().isForbidden();
  }

  @Test
  @DisplayName("링크를 끄면 거부하고 다시 켜면 같은 코드로 조회할 수 있다")
  void followsLinkActivation() {
    String schemaId = createSchema(project, "main");

    shareLink.deactivate();
    shareLink = shareLinkRepository.save(shareLink).block();
    assertError(HttpStatus.BAD_REQUEST, ShareLinkErrorCode.INVALID_LINK.code(),
        ERD_PATH, shareLink.getCode());
    assertError(HttpStatus.BAD_REQUEST, ShareLinkErrorCode.INVALID_LINK.code(),
        SNAPSHOTS_PATH, shareLink.getCode(), schemaId);

    shareLink.activate();
    shareLink = shareLinkRepository.save(shareLink).block();
    webTestClient.get().uri(ERD_PATH, shareLink.getCode()).exchange()
        .expectStatus().isOk();
    webTestClient.get().uri(SNAPSHOTS_PATH, shareLink.getCode(), schemaId)
        .exchange().expectStatus().isOk();
  }

  @Test
  @DisplayName("존재하지 않는 코드는 404를 반환한다")
  void rejectsUnknownCode() {
    String schemaId = createSchema(project, "main");

    for (String code : new String[] { "f".repeat(32), "not-a-valid-code" }) {
      assertError(HttpStatus.NOT_FOUND, ShareLinkErrorCode.NOT_FOUND.code(),
          ERD_PATH, code);
      assertError(HttpStatus.NOT_FOUND, ShareLinkErrorCode.NOT_FOUND.code(),
          SNAPSHOTS_PATH, code, schemaId);
    }
  }

  @Test
  @DisplayName("다른 프로젝트의 스키마는 없는 스키마와 똑같이 404를 반환한다")
  void rejectsSchemaOfAnotherProject() {
    createSchema(project, "main");
    Project otherProject = createProjectOwnedByAdmin("Other Project");
    saveShareLink(otherProject, "b");
    String otherSchemaId = createSchema(otherProject, "secret");

    for (String schemaId : new String[] { otherSchemaId, nextId() }) {
      webTestClient.get().uri(SNAPSHOTS_PATH, shareLink.getCode(), schemaId)
          .exchange()
          .expectStatus().isNotFound().expectBody()
          .jsonPath("$.reason").isEqualTo(SchemaErrorCode.NOT_FOUND.code())
          .jsonPath("$.detail").isEqualTo("Schema not found: " + schemaId);
    }
  }

  private void assertError(HttpStatus status, String reason, String path,
      Object... variables) {
    webTestClient.get().uri(path, variables).exchange()
        .expectStatus().isEqualTo(status).expectBody()
        .jsonPath("$.reason").isEqualTo(reason);
  }

  private Project createProjectOwnedByAdmin(String name) {
    Project created = saveProject(
        saveWorkspace(name + " Workspace", "Description").getId(), name,
        "Description");
    addProjectMember(created.getId(), adminId, ProjectRole.ADMIN);
    return created;
  }

  private ShareLink saveShareLink(Project target, String codeCharacter) {
    return shareLinkRepository.save(ShareLink.create(nextId(), target.getId(),
        codeCharacter.repeat(32))).block();
  }

  private String createSchema(Project target, String name) {
    return blockAsAdmin(createSchemaUseCase.createSchema(new CreateSchemaCommand(
        target.getId(), name, "utf8mb4", "utf8mb4_general_ci")))
        .result().id();
  }

  private String createTable(String schemaId, String name) {
    JsonNode extra = objectMapper.createObjectNode()
        .set("position", objectMapper.createObjectNode().put("x", 100).put("y", 200));
    return blockAsAdmin(createTableUseCase.createTable(new CreateTableCommand(
        schemaId, name, "utf8mb4", "utf8mb4_general_ci", extra)))
        .result().tableId();
  }

  private <T> T blockAsAdmin(Mono<T> mono) {
    return mono
        .contextWrite(ProjectAccessRequesterContext.withRequesterId(adminId))
        .block();
  }

  private void cleanupErd() {
    Flux.just("db_tables", "db_schemas")
        .concatMap(table -> databaseClient.sql("DELETE FROM " + table)
            .fetch().rowsUpdated())
        .blockLast();
  }

}
