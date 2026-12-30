package com.schemafy.core.user.domain;

import java.time.Instant;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import com.schemafy.core.common.exception.DomainException;
import com.schemafy.core.user.domain.exception.UserErrorCode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@DisplayName("UserPolicy")
class UserPolicyTest {

  @Test
  @DisplayName("name 정책을 검증한다")
  void validatesName() {
    assertThat(UserPolicy.isValidName("Tester")).isTrue();
    assertThat(UserPolicy.isValidName("a".repeat(UserPolicy.MAX_NAME_LENGTH))).isTrue();
    assertThat(UserPolicy.isValidName(null)).isFalse();
    assertThat(UserPolicy.isValidName(" ")).isFalse();
    assertThat(UserPolicy.isValidName("a".repeat(UserPolicy.MAX_NAME_LENGTH + 1))).isFalse();
  }

  @Test
  @DisplayName("name 정책을 만족하지 않으면 INVALID_PARAMETER를 반환한다")
  void validateNameRejectsInvalidName() {
    assertThatThrownBy(() -> UserPolicy.validateName(" "))
        .matches(DomainException.hasErrorCode(UserErrorCode.INVALID_PARAMETER));
  }

  @Test
  @DisplayName("password 정책을 검증한다")
  void validatesPassword() {
    assertThat(UserPolicy.isValidPassword("password")).isTrue();
    assertThat(UserPolicy.isValidPassword("a".repeat(72))).isTrue();
    assertThat(UserPolicy.isValidPassword("a".repeat(73))).isFalse();
    assertThat(UserPolicy.isValidPassword("가".repeat(24))).isTrue();
    assertThat(UserPolicy.isValidPassword("가".repeat(25))).isFalse();
    assertThat(UserPolicy.isValidPassword(null)).isFalse();
    assertThat(UserPolicy.isValidPassword(" ")).isFalse();
    assertThat(UserPolicy.isValidPassword("passwrd")).isFalse();
  }

  @Test
  @DisplayName("name을 정책 최대 길이로 자른다")
  void truncatesName() {
    assertThat(UserPolicy.truncateName(null)).isNull();
    assertThat(UserPolicy.truncateName("Tester")).isEqualTo("Tester");
    assertThat(UserPolicy.truncateName("a".repeat(UserPolicy.MAX_NAME_LENGTH + 1)))
        .hasSize(UserPolicy.MAX_NAME_LENGTH);
  }

  @Test
  @DisplayName("프로필 상세 정보는 탈퇴한 사용자만 비공개하고 정지된 사용자는 공개한다")
  void profileDetailsVisibility() {
    User active = User.signUp(
        "active-user",
        "active@example.com",
        "Active User",
        "encoded-password");
    User inactive = active.withdraw(Instant.now());
    User softDeleted = new User(
        active.id(),
        active.email(),
        active.name(),
        active.password(),
        UserStatus.ACTIVE,
        active.createdAt(),
        active.updatedAt(),
        Instant.now());
    User suspended = new User(
        active.id(),
        active.email(),
        active.name(),
        active.password(),
        UserStatus.SUSPENDED,
        active.createdAt(),
        active.updatedAt(),
        null);

    assertThat(UserPolicy.isProfileDetailsVisible(active)).isTrue();
    assertThat(UserPolicy.isProfileDetailsVisible(inactive)).isFalse();
    assertThat(UserPolicy.isProfileDetailsVisible(softDeleted)).isFalse();
    assertThat(UserPolicy.isProfileDetailsVisible(suspended)).isTrue();
  }

}
