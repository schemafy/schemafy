package com.schemafy.api.collaboration.handler;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;

import org.springframework.core.io.buffer.DefaultDataBufferFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.reactive.socket.CloseStatus;
import org.springframework.web.reactive.socket.HandshakeInfo;
import org.springframework.web.reactive.socket.WebSocketMessage;
import org.springframework.web.reactive.socket.WebSocketSession;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import org.mockito.Mock;
import org.mockito.Mockito;
import org.mockito.junit.jupiter.MockitoExtension;
import org.reactivestreams.Publisher;

import com.schemafy.api.collaboration.security.ProjectAccessValidator;
import com.schemafy.api.collaboration.service.CollaborationDirectMessageSender;
import com.schemafy.api.collaboration.service.CollaborationService;
import com.schemafy.api.collaboration.service.SessionRegistry;
import com.schemafy.api.collaboration.service.model.SessionEntry;
import com.schemafy.api.collaboration.service.presence.CollaborationPresenceProperties;
import com.schemafy.api.common.security.principal.AuthenticatedUser;
import com.schemafy.core.common.exception.DomainException;
import com.schemafy.core.user.application.port.in.GetUserByIdQuery;
import com.schemafy.core.user.application.port.in.GetUserByIdUseCase;
import com.schemafy.core.user.domain.User;
import com.schemafy.core.user.domain.exception.UserErrorCode;

import reactor.core.Disposable;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.publisher.Sinks;
import reactor.test.StepVerifier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
@DisplayName("CollaborationWebSocketHandler 단위 테스트")
class CollaborationWebSocketHandlerTest {

  @Mock
  private CollaborationDirectMessageSender directMessageSender;

  @Mock
  private CollaborationService collaborationService;

  @Mock
  private SessionRegistry sessionRegistry;

  @Mock
  private ProjectAccessValidator projectAccessValidator;

  @Mock
  private GetUserByIdUseCase getUserByIdUseCase;

  @Mock
  private WebSocketSession session;

  @Mock
  private SessionEntry entry;

  private void givenActiveUser() {
    given(getUserByIdUseCase.getUserById(
        any(GetUserByIdQuery.class)))
        .willReturn(Mono.just(User.signUp("user-1", "test@example.com",
            "tester", "encoded")));
  }

  @Test
  @DisplayName("인증된 연결은 SESSION_READY를 JOIN보다 먼저 전송한다")
  void handle_sends_session_ready_before_join() {
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(
        directMessageSender, collaborationService, sessionRegistry,
        projectAccessValidator, new CollaborationPresenceProperties(),
        getUserByIdUseCase);
    givenActiveUser();
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    HandshakeInfo handshakeInfo = new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null);

    given(session.getHandshakeInfo()).willReturn(handshakeInfo);
    given(session.getId()).willReturn("session-1");
    given(projectAccessValidator.canAccess("project-1", "user-1"))
        .willReturn(Mono.just(true));
    given(sessionRegistry.addSession(eq("project-1"), eq("session-1"),
        eq(session), any()))
        .willReturn(entry);
    given(collaborationService.registerSession("project-1", "session-1",
        "user-1", "tester"))
        .willReturn(Mono.just(List.of()));
    given(directMessageSender.sendSessionReady(entry, "session-1",
        List.of()))
        .willReturn(Mono.empty());
    given(collaborationService.notifyJoin("project-1", "session-1",
        "user-1", "tester"))
        .willReturn(Mono.empty());
    given(session.receive()).willReturn(Flux.never());
    given(entry.outboundFlux()).willReturn(Flux.never());
    given(session.send(any())).willReturn(Mono.never());
    given(session.closeStatus()).willReturn(Mono.never());
    given(entry.sampledCursorFlux()).willReturn(Flux.never());
    given(collaborationService.removeSession("project-1", "session-1"))
        .willReturn(Mono.empty());

    Disposable subscription = handler.handle(session).subscribe();

    InOrder inOrder = inOrder(directMessageSender, collaborationService);
    inOrder.verify(collaborationService).registerSession("project-1",
        "session-1", "user-1", "tester");
    inOrder.verify(directMessageSender).sendSessionReady(entry,
        "session-1", List.of());
    inOrder.verify(collaborationService).notifyJoin("project-1",
        "session-1", "user-1", "tester");

    subscription.dispose();

    verify(sessionRegistry).addSession(eq("project-1"), eq("session-1"),
        eq(session), any());
  }

  @Test
  @DisplayName("브라우저 PONG을 받으면 presence heartbeat를 갱신한다")
  void handle_refreshes_presence_when_pong_received() {
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(
        directMessageSender, collaborationService, sessionRegistry,
        projectAccessValidator, new CollaborationPresenceProperties(),
        getUserByIdUseCase);
    givenActiveUser();
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    HandshakeInfo handshakeInfo = new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null);

    given(session.getHandshakeInfo()).willReturn(handshakeInfo);
    given(session.getId()).willReturn("session-1");
    given(projectAccessValidator.canAccess("project-1", "user-1"))
        .willReturn(Mono.just(true));
    given(sessionRegistry.addSession(eq("project-1"), eq("session-1"),
        eq(session), any()))
        .willReturn(entry);
    given(collaborationService.registerSession("project-1", "session-1",
        "user-1", "tester"))
        .willReturn(Mono.just(List.of()));
    given(directMessageSender.sendSessionReady(entry, "session-1",
        List.of()))
        .willReturn(Mono.empty());
    given(collaborationService.notifyJoin("project-1", "session-1",
        "user-1", "tester"))
        .willReturn(Mono.empty());
    given(session.receive()).willReturn(Flux.just(message(
        WebSocketMessage.Type.PONG)));
    given(entry.outboundFlux()).willReturn(Flux.never());
    given(session.send(any())).willReturn(Mono.never());
    given(session.closeStatus()).willReturn(Mono.never());
    given(entry.sampledCursorFlux()).willReturn(Flux.never());
    given(collaborationService.refreshPresence("project-1", "session-1"))
        .willReturn(Mono.empty());
    given(collaborationService.removeSession("project-1", "session-1"))
        .willReturn(Mono.empty());

    Disposable subscription = handler.handle(session).subscribe();

    verify(collaborationService, timeout(1000)).refreshPresence("project-1",
        "session-1");

    subscription.dispose();

    verify(session, never()).close(any());
  }

  @Test
  @DisplayName("inbound 메시지는 payload를 먼저 캡처하고 수신 순서대로 처리한다")
  void handle_processesInboundMessagesInReceiveOrder() {
    User activeUser = User.signUp("user-1", "test@example.com",
        "tester", "encoded");
    Sinks.One<User> firstLookup = Sinks.one();
    Sinks.One<Void> firstDispatch = Sinks.one();
    List<String> events = new ArrayList<>();
    int[] lookupCount = { 0 };

    given(getUserByIdUseCase.getUserById(any(GetUserByIdQuery.class)))
        .willAnswer(invocation -> {
          int currentLookup = ++lookupCount[0];
          events.add("lookup-" + currentLookup);
          return switch (currentLookup) {
          case 1, 3 -> Mono.just(activeUser);
          case 2 -> firstLookup.asMono();
          default -> Mono.error(new IllegalStateException(
              "Unexpected user state lookup"));
          };
        });

    WebSocketMessage firstMessage = Mockito.mock(WebSocketMessage.class);
    given(firstMessage.getType()).willReturn(WebSocketMessage.Type.TEXT);
    given(firstMessage.getPayloadAsText()).willReturn("preview-update");
    given(collaborationService.handleMessage("project-1", "session-1",
        "preview-update")).willAnswer(invocation -> {
          events.add("dispatch-preview-update");
          return firstDispatch.asMono();
        });
    given(collaborationService.handleMessage("project-1", "session-1",
        "preview-clear")).willAnswer(invocation -> {
          events.add("dispatch-preview-clear");
          return Mono.empty();
        });

    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = givenConnectedSession(
        Duration.ofDays(1), Flux.just(firstMessage,
            textMessage("preview-clear")), closeSignal);

    Disposable subscription = handler.handle(session).subscribe();

    InOrder inOrder = inOrder(getUserByIdUseCase, firstMessage);
    inOrder.verify(getUserByIdUseCase).getUserById(any(GetUserByIdQuery.class));
    inOrder.verify(firstMessage).getType();
    inOrder.verify(firstMessage).getPayloadAsText();
    inOrder.verify(getUserByIdUseCase).getUserById(any(GetUserByIdQuery.class));
    verify(getUserByIdUseCase, times(2))
        .getUserById(any(GetUserByIdQuery.class));
    assertThat(events).containsExactly("lookup-1", "lookup-2");

    firstLookup.tryEmitValue(activeUser);

    verify(collaborationService, timeout(1000)).handleMessage("project-1",
        "session-1", "preview-update");
    assertThat(events).containsExactly("lookup-1", "lookup-2",
        "dispatch-preview-update");
    verify(getUserByIdUseCase, times(2))
        .getUserById(any(GetUserByIdQuery.class));

    firstDispatch.tryEmitEmpty();

    verify(collaborationService, timeout(1000)).handleMessage("project-1",
        "session-1", "preview-clear");
    verify(getUserByIdUseCase, timeout(1000).times(3))
        .getUserById(any(GetUserByIdQuery.class));
    assertThat(events).containsExactly("lookup-1", "lookup-2",
        "dispatch-preview-update", "lookup-3", "dispatch-preview-clear");

    subscription.dispose();
  }

  @Test
  @DisplayName("메시지 handler 오류는 해당 프레임만 끝내고 다음 프레임을 처리한다")
  void handle_continuesAfterInboundMessageHandlerError() {
    givenActiveUser();
    given(collaborationService.handleMessage("project-1", "session-1",
        "preview-update"))
        .willReturn(Mono.error(new IllegalStateException("dispatch failed")));
    given(collaborationService.handleMessage("project-1", "session-1",
        "preview-clear")).willReturn(Mono.empty());

    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = givenConnectedSession(
        Duration.ofDays(1), Flux.just(textMessage("preview-update"),
            textMessage("preview-clear")), closeSignal);

    Disposable subscription = handler.handle(session).subscribe();

    verify(collaborationService, timeout(1000)).handleMessage("project-1",
        "session-1", "preview-update");
    verify(collaborationService, timeout(1000)).handleMessage("project-1",
        "session-1", "preview-clear");

    subscription.dispose();
  }

  @Test
  @DisplayName("presence heartbeat는 protocol PING frame으로 전송한다")
  void handle_sends_protocol_ping_frame_for_presence_heartbeat() {
    CollaborationPresenceProperties properties = new CollaborationPresenceProperties();
    properties.setHeartbeatInterval(Duration.ofMillis(10));
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(
        directMessageSender, collaborationService, sessionRegistry,
        projectAccessValidator, properties, getUserByIdUseCase);
    givenActiveUser();
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    HandshakeInfo handshakeInfo = new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null);
    Sinks.Many<WebSocketMessage> sentMessages = Sinks.many()
        .unicast()
        .onBackpressureBuffer();

    given(session.getHandshakeInfo()).willReturn(handshakeInfo);
    given(session.getId()).willReturn("session-1");
    given(projectAccessValidator.canAccess("project-1", "user-1"))
        .willReturn(Mono.just(true));
    given(sessionRegistry.addSession(eq("project-1"), eq("session-1"),
        eq(session), any()))
        .willReturn(entry);
    given(collaborationService.registerSession("project-1", "session-1",
        "user-1", "tester"))
        .willReturn(Mono.just(List.of()));
    given(directMessageSender.sendSessionReady(entry, "session-1",
        List.of()))
        .willReturn(Mono.empty());
    given(collaborationService.notifyJoin("project-1", "session-1",
        "user-1", "tester"))
        .willReturn(Mono.empty());
    given(session.receive()).willReturn(Flux.never());
    given(entry.outboundFlux()).willReturn(Flux.never());
    given(session.closeStatus()).willReturn(Mono.never());
    given(entry.sampledCursorFlux()).willReturn(Flux.never());
    given(session.pingMessage(any())).willReturn(message(
        WebSocketMessage.Type.PING));
    given(session.send(any())).willAnswer(invocation -> {
      @SuppressWarnings("unchecked")
      Publisher<WebSocketMessage> publisher = invocation.getArgument(0);
      return Flux.from(publisher)
          .doOnNext(message -> sentMessages.tryEmitNext(message))
          .then();
    });
    given(collaborationService.removeSession("project-1", "session-1"))
        .willReturn(Mono.empty());

    Disposable subscription = handler.handle(session).subscribe();

    StepVerifier.create(sentMessages.asFlux()
        .filter(message -> message.getType() == WebSocketMessage.Type.PING)
        .next())
        .assertNext(message -> assertThat(message.getType())
            .isEqualTo(WebSocketMessage.Type.PING))
        .expectComplete()
        .verify(Duration.ofSeconds(1));

    subscription.dispose();
  }

  @Test
  @DisplayName("접근 검증 전에는 세션과 presence 처리를 시작하지 않고 거부 시 1008로 종료한다")
  void handle_deniesAccessWithoutSessionSideEffects() {
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(
        directMessageSender, collaborationService, sessionRegistry,
        projectAccessValidator, new CollaborationPresenceProperties(),
        getUserByIdUseCase);
    givenActiveUser();
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    HandshakeInfo handshakeInfo = new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null);
    Sinks.One<Boolean> accessDecision = Sinks.one();

    given(session.getHandshakeInfo()).willReturn(handshakeInfo);
    given(session.getId()).willReturn("session-1");
    given(projectAccessValidator.canAccess("project-1", "user-1"))
        .willReturn(accessDecision.asMono());
    given(session.close(any())).willReturn(Mono.empty());

    Disposable subscription = handler.handle(session).subscribe();

    verifyNoInteractions(sessionRegistry, collaborationService,
        directMessageSender);
    verify(session, never()).receive();
    verify(session, never()).send(any());

    accessDecision.tryEmitValue(false);

    ArgumentCaptor<CloseStatus> closeStatus = ArgumentCaptor.forClass(
        CloseStatus.class);
    verify(session, timeout(1000)).close(closeStatus.capture());
    assertThat(closeStatus.getValue().getCode()).isEqualTo(1008);
    verifyNoInteractions(sessionRegistry, collaborationService,
        directMessageSender);
    verify(session, never()).receive();
    verify(session, never()).send(any());

    subscription.dispose();
  }

  @Test
  @DisplayName("탈퇴한 사용자의 WebSocket handshake를 1008로 종료한다")
  void handle_deniesInactiveUserWithoutSessionSideEffects() {
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(
        directMessageSender, collaborationService, sessionRegistry,
        projectAccessValidator, new CollaborationPresenceProperties(),
        getUserByIdUseCase);
    given(getUserByIdUseCase.getUserById(
        any(GetUserByIdQuery.class))).willReturn(Mono.error(
            new DomainException(UserErrorCode.NOT_FOUND)));
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    HandshakeInfo handshakeInfo = new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null);

    given(session.getHandshakeInfo()).willReturn(handshakeInfo);
    given(session.getId()).willReturn("session-1");
    given(session.close(any())).willReturn(Mono.empty());

    StepVerifier.create(handler.handle(session))
        .verifyComplete();

    ArgumentCaptor<CloseStatus> closeStatus = ArgumentCaptor.forClass(
        CloseStatus.class);
    verify(session).close(closeStatus.capture());
    assertThat(closeStatus.getValue().getCode()).isEqualTo(1008);
    verifyNoInteractions(sessionRegistry, collaborationService,
        directMessageSender, projectAccessValidator);
  }

  @Test
  @DisplayName("상태 조회 DB 오류는 handshake에서 1011로 종료하고 세션 등록을 하지 않는다")
  void handle_closesOnUserStateLookupFailureBeforeSessionRegistration() {
    given(getUserByIdUseCase.getUserById(
        any(GetUserByIdQuery.class)))
        .willReturn(Mono.error(new IllegalStateException("database unavailable")));
    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(
        directMessageSender, collaborationService, sessionRegistry,
        projectAccessValidator, new CollaborationPresenceProperties(),
        getUserByIdUseCase);
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    given(session.getHandshakeInfo()).willReturn(new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null));
    given(session.close(any())).willAnswer(invocation -> {
      closeSignal.tryEmitValue(invocation.getArgument(0));
      return Mono.empty();
    });

    StepVerifier.create(handler.handle(session)).verifyComplete();

    assertCloseCode(closeSignal, 1011);
    verifyNoInteractions(sessionRegistry, collaborationService,
        directMessageSender, projectAccessValidator);
  }

  @Test
  @DisplayName("상태 조회 DB 오류는 inbound 처리 전에 1011로 종료한다")
  void handle_closesOnUserStateLookupFailureBeforeInboundWork() {
    given(getUserByIdUseCase.getUserById(
        any(GetUserByIdQuery.class)))
        .willReturn(Mono.just(User.signUp("user-1", "test@example.com",
            "tester", "encoded")),
            Mono.error(new IllegalStateException("database unavailable")));
    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = givenConnectedSession(
        Duration.ofSeconds(1), Flux.just(message(WebSocketMessage.Type.TEXT),
            message(WebSocketMessage.Type.TEXT)), closeSignal);

    StepVerifier.create(handler.handle(session)).verifyComplete();

    verify(getUserByIdUseCase, times(2))
        .getUserById(any(GetUserByIdQuery.class));
    ArgumentCaptor<CloseStatus> closeStatus = ArgumentCaptor.forClass(
        CloseStatus.class);
    verify(session).close(closeStatus.capture());
    assertThat(closeStatus.getValue().getCode()).isEqualTo(1011);
    verify(collaborationService, never()).handleMessage(any(), any(), any());
    verify(collaborationService, timeout(1000)).removeSession("project-1",
        "session-1");
  }

  @Test
  @DisplayName("상태 조회 중 연결이 닫히면 조회를 취소하고 세션을 제거한다")
  void handle_cancelsPendingStateLookupOnClose() {
    AtomicBoolean cancelled = new AtomicBoolean();
    Sinks.One<Boolean> lookupStarted = Sinks.one();
    given(getUserByIdUseCase.getUserById(any(GetUserByIdQuery.class)))
        .willReturn(Mono.just(User.signUp("user-1", "test@example.com", "tester", "encoded")),
            Mono.<User>never().doOnSubscribe(subscription -> lookupStarted.tryEmitValue(true))
                .doOnCancel(() -> cancelled.set(true)));
    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = givenConnectedSession(
        Duration.ofMillis(10), Flux.never(), closeSignal);

    StepVerifier.create(handler.handle(session))
        .then(() -> {
          lookupStarted.asMono().block(Duration.ofSeconds(2));
          closeSignal.tryEmitValue(CloseStatus.NORMAL);
        })
        .verifyComplete();

    assertThat(cancelled.get()).isTrue();
    verify(collaborationService).removeSession("project-1", "session-1");
  }

  @Test
  @DisplayName("유휴 세션의 상태 조회 DB 오류도 1011로 종료한다")
  void handle_closesOnUserStateLookupFailureFromIdleMonitor() {
    given(getUserByIdUseCase.getUserById(
        any(GetUserByIdQuery.class)))
        .willReturn(Mono.just(User.signUp("user-1", "test@example.com",
            "tester", "encoded")),
            Mono.error(new IllegalStateException("database unavailable")));
    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = givenConnectedSession(
        Duration.ofMillis(10), Flux.never(), closeSignal);

    StepVerifier.create(handler.handle(session)).verifyComplete();

    ArgumentCaptor<CloseStatus> closeStatus = ArgumentCaptor.forClass(
        CloseStatus.class);
    verify(session, timeout(1000)).close(closeStatus.capture());
    assertThat(closeStatus.getValue().getCode()).isEqualTo(1011);
    verify(collaborationService, timeout(1000)).removeSession("project-1",
        "session-1");
  }

  @Test
  @DisplayName("inbound 처리 중 탈퇴가 확인되면 1008로 종료하고 세션을 정리한다")
  void handle_closesAndRemovesSessionWhenInboundDetectsInactiveUser() {
    given(getUserByIdUseCase.getUserById(
        any(GetUserByIdQuery.class)))
        .willReturn(Mono.just(User.signUp("user-1", "test@example.com",
            "tester", "encoded")),
            Mono.error(new DomainException(UserErrorCode.NOT_FOUND)));
    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = givenConnectedSession(
        Duration.ofSeconds(1), Flux.just(message(WebSocketMessage.Type.TEXT),
            message(WebSocketMessage.Type.TEXT)), closeSignal);

    StepVerifier.create(handler.handle(session)).verifyComplete();

    verify(getUserByIdUseCase, times(2))
        .getUserById(any(GetUserByIdQuery.class));
    assertCloseCode(closeSignal, 1008);
    verify(collaborationService, never()).handleMessage(any(), any(), any());
    verify(collaborationService, timeout(1000)).removeSession("project-1",
        "session-1");
  }

  @Test
  @DisplayName("유휴 상태 확인에서 탈퇴가 확인되면 1008로 종료하고 세션을 정리한다")
  void handle_closesAndRemovesSessionWhenIdleMonitorDetectsInactiveUser() {
    given(getUserByIdUseCase.getUserById(
        any(GetUserByIdQuery.class)))
        .willReturn(Mono.just(User.signUp("user-1", "test@example.com",
            "tester", "encoded")),
            Mono.error(new DomainException(UserErrorCode.NOT_FOUND)));
    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    CollaborationWebSocketHandler handler = givenConnectedSession(
        Duration.ofMillis(10), Flux.never(), closeSignal);

    StepVerifier.create(handler.handle(session)).verifyComplete();

    assertCloseCode(closeSignal, 1008);
    verify(collaborationService, timeout(1000)).removeSession("project-1",
        "session-1");
  }

  @Test
  @DisplayName("사용자 상태 확인은 설정된 heartbeat 간격을 그대로 사용한다")
  void handle_usesConfiguredHeartbeatIntervalForUserStateCheck() {
    given(getUserByIdUseCase.getUserById(any(GetUserByIdQuery.class)))
        .willReturn(Mono.just(User.signUp("user-1", "test@example.com", "tester", "encoded")),
            Mono.error(new DomainException(UserErrorCode.NOT_FOUND)));
    Sinks.One<CloseStatus> closeSignal = Sinks.one();
    StepVerifier.withVirtualTime(() -> givenConnectedSession(
        Duration.ofMinutes(5), Flux.never(), closeSignal).handle(session))
        .expectSubscription()
        .thenAwait(Duration.ofMinutes(5).minusMillis(1))
        .then(() -> verify(session, never()).close(any()))
        .thenAwait(Duration.ofMillis(1))
        .verifyComplete();
    assertCloseCode(closeSignal, 1008);
    verify(collaborationService).removeSession("project-1", "session-1");
  }

  private CollaborationWebSocketHandler givenConnectedSession(
      Duration heartbeatInterval, Flux<WebSocketMessage> inbound,
      Sinks.One<CloseStatus> closeSignal) {
    CollaborationPresenceProperties properties = new CollaborationPresenceProperties();
    properties.setHeartbeatInterval(heartbeatInterval);
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(directMessageSender,
        collaborationService, sessionRegistry, projectAccessValidator,
        properties, getUserByIdUseCase);
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    HandshakeInfo handshakeInfo = new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null);

    given(session.getHandshakeInfo()).willReturn(handshakeInfo);
    given(session.getId()).willReturn("session-1");
    given(projectAccessValidator.canAccess("project-1", "user-1"))
        .willReturn(Mono.just(true));
    given(sessionRegistry.addSession(eq("project-1"), eq("session-1"),
        eq(session), any())).willReturn(entry);
    given(collaborationService.registerSession("project-1", "session-1",
        "user-1", "tester")).willReturn(Mono.just(List.of()));
    given(directMessageSender.sendSessionReady(entry, "session-1", List.of()))
        .willReturn(Mono.empty());
    given(collaborationService.notifyJoin("project-1", "session-1", "user-1",
        "tester")).willReturn(Mono.empty());
    given(session.receive()).willReturn(inbound);
    given(session.closeStatus()).willReturn(closeSignal.asMono());
    Mockito.lenient().when(session.close(any())).thenAnswer(invocation -> {
      closeSignal.tryEmitValue(invocation.getArgument(0));
      return Mono.empty();
    });
    Mockito.lenient().when(session.pingMessage(any()))
        .thenReturn(message(WebSocketMessage.Type.PING));
    given(entry.outboundFlux()).willReturn(Flux.never());
    given(session.send(any())).willAnswer(invocation -> Flux
        .from(invocation.<Publisher<WebSocketMessage>>getArgument(0))
        .takeUntilOther(closeSignal.asMono())
        .then());
    given(entry.sampledCursorFlux()).willReturn(Flux.never());
    given(collaborationService.removeSession("project-1", "session-1"))
        .willReturn(Mono.empty());
    return handler;
  }

  private void assertCloseCode(Sinks.One<CloseStatus> closeSignal, int code) {
    assertThat(closeSignal.asMono().block(Duration.ofSeconds(1)).getCode())
        .isEqualTo(code);
  }

  @Test
  @DisplayName("접근 검증 오류는 세션 부수 효과 없이 1011로 종료한다")
  void handle_closesOnAccessValidationErrorWithoutSessionSideEffects() {
    CollaborationWebSocketHandler handler = new CollaborationWebSocketHandler(
        directMessageSender, collaborationService, sessionRegistry,
        projectAccessValidator, new CollaborationPresenceProperties(),
        getUserByIdUseCase);
    givenActiveUser();
    Authentication authentication = new UsernamePasswordAuthenticationToken(
        AuthenticatedUser.of("user-1", "tester"), null);
    HandshakeInfo handshakeInfo = new HandshakeInfo(
        URI.create("ws://localhost/ws/collaboration?projectId=project-1"),
        HttpHeaders.EMPTY, Mono.just(authentication), null);

    given(session.getHandshakeInfo()).willReturn(handshakeInfo);
    given(session.getId()).willReturn("session-1");
    given(projectAccessValidator.canAccess("project-1", "user-1"))
        .willReturn(Mono.error(new IllegalStateException("database unavailable")));
    given(session.close(any())).willReturn(Mono.empty());

    StepVerifier.create(handler.handle(session))
        .verifyComplete();

    ArgumentCaptor<CloseStatus> closeStatus = ArgumentCaptor.forClass(
        CloseStatus.class);
    verify(session).close(closeStatus.capture());
    assertThat(closeStatus.getValue().getCode()).isEqualTo(1011);
    verifyNoInteractions(sessionRegistry, collaborationService,
        directMessageSender);
    verify(session, never()).receive();
    verify(session, never()).send(any());
  }

  private WebSocketMessage message(WebSocketMessage.Type type) {
    return new WebSocketMessage(type,
        new DefaultDataBufferFactory().wrap(new byte[0]));
  }

  private WebSocketMessage textMessage(String payload) {
    return new WebSocketMessage(WebSocketMessage.Type.TEXT,
        new DefaultDataBufferFactory().wrap(
            payload.getBytes(StandardCharsets.UTF_8)));
  }

}
