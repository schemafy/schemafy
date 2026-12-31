package com.schemafy.api.project.docs;

import org.springframework.restdocs.payload.JsonFieldType;
import org.springframework.restdocs.snippet.Snippet;

import com.schemafy.api.common.docs.RestDocsSnippets;

import static org.springframework.restdocs.payload.PayloadDocumentation.fieldWithPath;
import static org.springframework.restdocs.payload.PayloadDocumentation.subsectionWithPath;
import static org.springframework.restdocs.request.RequestDocumentation.parameterWithName;
import static org.springframework.restdocs.request.RequestDocumentation.pathParameters;

/** Public ShareLink API 문서화를 위한 스니펫 제공 클래스 */
public class PublicShareLinkApiSnippets extends RestDocsSnippets {

  // ========== GET /public/api/v1.0/share/{code} - 공유 링크로 프로젝트 접근 ==========

  /** 공유 링크 접근 경로 파라미터 */
  public static Snippet accessByLinkPathParameters() {
    return pathParameters(
        parameterWithName("code")
            .description("공개 공유 링크 식별자 (하이픈 없는 32자리 소문자 hexadecimal)"));
  }

  /** 공유 링크 접근 응답 헤더 */
  public static Snippet accessByLinkResponseHeaders() {
    return createResponseHeadersSnippet(commonResponseHeaders());
  }

  /** 공유 링크 접근 응답 */
  public static Snippet accessByLinkResponse() {
    return createResponseFieldsSnippet(
        successResponseFields(
            fieldWithPath("projectId")
                .type(JsonFieldType.STRING)
                .description("프로젝트 ID"),
            fieldWithPath("projectName")
                .type(JsonFieldType.STRING)
                .description("프로젝트 이름"),
            fieldWithPath("description")
                .type(JsonFieldType.STRING)
                .description("프로젝트 설명").optional()));
  }

  /** 비활성 공유 링크 접근 오류 응답 */
  public static Snippet accessByLinkErrorResponse() {
    return createResponseFieldsSnippet(errorResponseFields());
  }

  // ========== GET /public/api/v1.0/share/{code}/erd - 공유 ERD 초기 조회 ==========

  /** 공유 ERD 초기 조회 응답 */
  public static Snippet sharedErdResponse() {
    return createResponseFieldsSnippet(
        successResponseFields(
            fieldWithPath("schemas").type(JsonFieldType.ARRAY)
                .description("스키마 목록 (생성일, ID 오름차순)"),
            fieldWithPath("schemas[].id").type(JsonFieldType.STRING)
                .description("스키마 ID"),
            fieldWithPath("schemas[].projectId").type(JsonFieldType.STRING)
                .description("프로젝트 ID"),
            fieldWithPath("schemas[].name").type(JsonFieldType.STRING)
                .description("스키마 이름"),
            fieldWithPath("schemas[].charset").type(JsonFieldType.STRING)
                .description("문자셋"),
            fieldWithPath("schemas[].collation").type(JsonFieldType.STRING)
                .description("콜레이션"),
            fieldWithPath("initialSchemaId").type(JsonFieldType.STRING)
                .description("목록의 첫 스키마 ID. 스키마가 없으면 null")
                .optional(),
            fieldWithPath("initialSnapshot").type(JsonFieldType.OBJECT)
                .description("첫 스키마의 스냅샷. 스키마가 없으면 null")
                .optional(),
            fieldWithPath("initialSnapshot.currentRevision")
                .type(JsonFieldType.NUMBER)
                .description("스냅샷 기준 schema revision"),
            subsectionWithPath("initialSnapshot.snapshots")
                .type(JsonFieldType.OBJECT)
                .description("테이블 ID keyed snapshot map")));
  }

  // ========== GET /public/api/v1.0/share/{code}/schemas/{schemaId}/snapshots ==========

  /** 공유 스키마 스냅샷 조회 경로 파라미터 */
  public static Snippet sharedSchemaSnapshotsPathParameters() {
    return pathParameters(
        parameterWithName("code")
            .description("공개 공유 링크 식별자 (하이픈 없는 32자리 소문자 hexadecimal)"),
        parameterWithName("schemaId")
            .description("공유된 프로젝트에 속한 스키마 ID"));
  }

  /** 공유 스키마 스냅샷 조회 응답 */
  public static Snippet sharedSchemaSnapshotsResponse() {
    return createResponseFieldsSnippet(
        successResponseFields(
            fieldWithPath("currentRevision").type(JsonFieldType.NUMBER)
                .description("스냅샷 기준 schema revision"),
            subsectionWithPath("snapshots").type(JsonFieldType.OBJECT)
                .description("테이블 ID keyed snapshot map")));
  }

}
