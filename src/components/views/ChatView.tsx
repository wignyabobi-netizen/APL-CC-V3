import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUp,
  Bot,
  Check,
  CheckCircle2,
  FileCode2,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import { useStudio } from '../../context/StudioContext';
import { CLAUDE_CODE_MODES, SLASH_COMMANDS } from '../../data/mockStudioData';
import { ChatMessage } from '../../types/studio';
import {
  clampSelectionRange,
  COMPOSER_DEFAULT_LINE_HEIGHT,
  computeComposerMetrics,
  getComposerDraftKey,
} from '../../utils/composerHelpers';
import { ConnectionStatusDot } from '../ui/ConnectionStatusDot';
import { MotionButton } from '../ui/MotionButton';
import { StudioTooltip } from '../ui/StudioTooltip';
import {
  EASE_SETTLE,
  getBannerMotion,
  getListItemMotion,
  getPopoverMotion,
  getStatusSwapMotion,
  MOTION_DURATION,
  SPRING_TACTILE,
} from '../ui/motionSystem';

export const ChatView: React.FC = () => {
  const prefersReducedMotion = useReducedMotion();
  const {
    t,
    tf,
    activeConversation,
    settings,
    bridgeStatus,
    claudeCliAvailable,
    customAgents,
    sendPromptToClaude,
    submitDraftPrompt,
    stopActiveRun,
    respondToPermission,
    clearConversationContext,
    setConversationRequestedAgent,
    subscribeComposerDrafts,
    getComposerDraftsSnapshot,
    setComposerDraft,
    setActiveTab,
    selectPermissionMode,
    testLocalBridge,
    setInspectorTarget,
    showToast,
  } = useStudio();

  const composerDrafts = useSyncExternalStore(
    subscribeComposerDrafts,
    getComposerDraftsSnapshot,
    getComposerDraftsSnapshot
  );
  const draftKey = getComposerDraftKey(activeConversation?.id);
  const input = composerDrafts[draftKey] ?? '';
  const setInput = useCallback(
    (value: string) => setComposerDraft(draftKey, value),
    [draftKey, setComposerDraft]
  );

  const [expandedForKey, setExpandedForKey] = useState<string | null>(null);
  const [composerOverflow, setComposerOverflow] = useState({
    isOverflowing: false,
    shouldScroll: false,
  });
  const [draftAgentName, setDraftAgentName] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [isSubmittingDraft, setIsSubmittingDraft] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const restoreSelectionRafRef = useRef<number | null>(null);
  const activeDraftKeyRef = useRef(draftKey);
  activeDraftKeyRef.current = draftKey;
  const isExpanded = expandedForKey === draftKey;
  const prevExpandedRef = useRef(isExpanded);
  const prevDraftKeyRef = useRef(draftKey);

  const isRunning = activeConversation?.runtimeStatus === 'running';
  const pendingPermission = activeConversation?.pendingPermission || null;
  const messages = activeConversation?.messages || [];
  const activeModeLabel =
    t.modes[settings.permissionPolicy]?.shortLabel || settings.permissionPolicy;

  const enabledAgents = useMemo(
    () => customAgents.filter((a) => a.enabled),
    [customAgents]
  );

  const slashSuggestions = useMemo(() => {
    const trimmed = input.trim();
    if (!trimmed.startsWith('/')) return [];
    const token = trimmed.split(/\s+/)[0].toLowerCase();
    return SLASH_COMMANDS.filter((sc) => sc.command.startsWith(token)).map((sc) => ({
      ...sc,
      localizedDescription:
        t.slashCommands[sc.command as keyof typeof t.slashCommands] || sc.description,
    }));
  }, [input, t.slashCommands]);

  const agentMentionSuggestions = useMemo(() => {
    const trimmed = input.trimStart();
    if (!trimmed.startsWith('@')) return [];
    const token = trimmed.slice(1).split(/\s+/)[0].toLowerCase();
    if (trimmed.includes(' ')) return [];
    return enabledAgents.filter((a) => a.name.toLowerCase().includes(token));
  }, [enabledAgents, input]);

  useEffect(() => {
    setDraftError(null);
    setExpandedForKey((prev) => (prev === draftKey ? prev : null));
    if (restoreSelectionRafRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(restoreSelectionRafRef.current);
      restoreSelectionRafRef.current = null;
    }
    return () => {
      if (restoreSelectionRafRef.current !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(restoreSelectionRafRef.current);
        restoreSelectionRafRef.current = null;
      }
    };
  }, [draftKey]);

  const syncComposerLayout = useCallback(
    (animateHeight: boolean) => {
      const el = textareaRef.current;
      if (!el) return;

      const computed =
        typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
          ? window.getComputedStyle(el)
          : null;
      const parsedLineHeight = computed ? Number.parseFloat(computed.lineHeight) : Number.NaN;
      const parsedPadTop = computed ? Number.parseFloat(computed.paddingTop) : Number.NaN;
      const parsedPadBottom = computed ? Number.parseFloat(computed.paddingBottom) : Number.NaN;
      const parsedBorderTop = computed ? Number.parseFloat(computed.borderTopWidth) : Number.NaN;
      const parsedBorderBottom = computed
        ? Number.parseFloat(computed.borderBottomWidth)
        : Number.NaN;

      const lineHeight =
        Number.isFinite(parsedLineHeight) && parsedLineHeight > 0
          ? parsedLineHeight
          : COMPOSER_DEFAULT_LINE_HEIGHT;
      const verticalPadding =
        (Number.isFinite(parsedPadTop) ? parsedPadTop : 4) +
        (Number.isFinite(parsedPadBottom) ? parsedPadBottom : 4);
      const verticalBorder =
        (Number.isFinite(parsedBorderTop) ? parsedBorderTop : 0) +
        (Number.isFinite(parsedBorderBottom) ? parsedBorderBottom : 0);

      const prevHeight = el.style.height;
      const currentRenderedHeight = el.getBoundingClientRect().height;
      const prevScrollTop = el.scrollTop;
      const hadPreviousHeight = prevHeight.length > 0;

      // Measure full text height without interrupting active height transitions
      el.style.transition = 'none';
      el.style.height = '0px';
      const contentHeight = el.scrollHeight + verticalBorder;

      const viewportHeight =
        typeof window !== 'undefined'
          ? window.visualViewport?.height || window.innerHeight || 800
          : 800;

      const nextMetrics = computeComposerMetrics({
        contentHeight,
        viewportHeight,
        isExpanded,
        lineHeight,
        verticalPadding,
        verticalBorder,
      });

      const nextHeightPx = `${nextMetrics.height}px`;
      const startHeightPx =
        currentRenderedHeight > 0 ? `${Math.round(currentRenderedHeight)}px` : prevHeight;
      const shouldAnimate =
        animateHeight &&
        hadPreviousHeight &&
        !prefersReducedMotion &&
        startHeightPx !== nextHeightPx;

      if (shouldAnimate) {
        el.style.height = startHeightPx;
        el.scrollTop = prevScrollTop;
        void el.offsetHeight;
        el.style.transition = '';
        el.style.height = nextHeightPx;
      } else {
        el.style.height = nextHeightPx;
        el.scrollTop = prevScrollTop;
        el.style.transition = '';
      }

      setComposerOverflow((prev) =>
        prev.isOverflowing === nextMetrics.isOverflowing &&
        prev.shouldScroll === nextMetrics.shouldScroll
          ? prev
          : {
              isOverflowing: nextMetrics.isOverflowing,
              shouldScroll: nextMetrics.shouldScroll,
            }
      );
    },
    [isExpanded, prefersReducedMotion]
  );

  useLayoutEffect(() => {
    const switchedSession = prevDraftKeyRef.current !== draftKey;
    const toggledExpand = prevExpandedRef.current !== isExpanded;
    prevDraftKeyRef.current = draftKey;
    prevExpandedRef.current = isExpanded;
    syncComposerLayout(toggledExpand && !switchedSession);
  }, [draftKey, input, isExpanded, syncComposerLayout]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof window === 'undefined') return;

    const onViewportResize = () => syncComposerLayout(false);
    window.addEventListener('resize', onViewportResize);
    window.visualViewport?.addEventListener('resize', onViewportResize);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      let lastWidth = Math.round(el.getBoundingClientRect().width);
      ro = new ResizeObserver((entries) => {
        const nextWidth = Math.round(
          entries[0]?.contentRect.width ?? el.getBoundingClientRect().width
        );
        if (nextWidth !== lastWidth) {
          lastWidth = nextWidth;
          syncComposerLayout(false);
        }
      });
      ro.observe(el);
    }

    return () => {
      window.removeEventListener('resize', onViewportResize);
      window.visualViewport?.removeEventListener('resize', onViewportResize);
      ro?.disconnect();
    };
  }, [syncComposerLayout]);

  const handleToggleExpand = useCallback(() => {
    const el = textareaRef.current;
    const wasFocused = typeof document !== 'undefined' && document.activeElement === el;
    const snapshot = el
      ? clampSelectionRange(
          el.value.length,
          el.selectionStart,
          el.selectionEnd,
          el.selectionDirection ?? undefined
        )
      : null;
    const nextExpanded = expandedForKey !== draftKey;

    setExpandedForKey(nextExpanded ? draftKey : null);

    if (el && snapshot) {
      const capturedDraftKey = draftKey;
      const restoreSelection = () => {
        restoreSelectionRafRef.current = null;
        if (activeDraftKeyRef.current !== capturedDraftKey) return;
        const current = textareaRef.current;
        if (!current) return;
        const clamped = clampSelectionRange(
          current.value.length,
          snapshot.start,
          snapshot.end,
          snapshot.direction
        );
        if (wasFocused || nextExpanded) {
          current.focus({ preventScroll: true });
        }
        try {
          current.setSelectionRange(clamped.start, clamped.end, clamped.direction);
        } catch {
          // Ignore environments that restrict setSelectionRange on unfocused controls
        }
      };

      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        if (restoreSelectionRafRef.current !== null) {
          window.cancelAnimationFrame(restoreSelectionRafRef.current);
        }
        restoreSelectionRafRef.current = window.requestAnimationFrame(restoreSelection);
      } else {
        restoreSelection();
      }
    }
  }, [draftKey, expandedForKey]);

  const showExpandToggle = composerOverflow.isOverflowing || isExpanded;

  useEffect(() => {
    if (messages.length === 0 && !pendingPermission) {
      return;
    }
    endRef.current?.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth' });
  }, [messages.length, pendingPermission, prefersReducedMotion]);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isRunning || isSubmittingDraft) return;
    const targetDraftKey = draftKey;
    const targetConversation = activeConversation;
    const clearSubmittedDraft = () => {
      setComposerDraft(targetDraftKey, '');
      setExpandedForKey((prev) => (prev === targetDraftKey ? null : prev));
    };

    if (trimmed.startsWith('/')) {
      const cmd = trimmed.split(/\s+/)[0].toLowerCase();
      if (cmd === '/clear') {
        if (targetConversation) {
          clearConversationContext(targetConversation.id);
        } else {
          setDraftAgentName(null);
          setDraftError(null);
        }
        clearSubmittedDraft();
        return;
      }
      if (cmd === '/plan') {
        selectPermissionMode('plan');
        clearSubmittedDraft();
        return;
      }
      if (cmd === '/permissions' || cmd === '/memory') {
        setActiveTab('settings');
        clearSubmittedDraft();
        return;
      }
      if (cmd === '/doctor') {
        clearSubmittedDraft();
        await testLocalBridge();
        return;
      }
      if (cmd === '/model') {
        showToast(t.chat.modelSlashToast);
        clearSubmittedDraft();
        return;
      }
      if (cmd === '/compact') {
        if (
          !targetConversation ||
          (targetConversation.messages.length === 0 && !targetConversation.claudeSessionId)
        ) {
          showToast(t.chat.compactNoConversation);
          clearSubmittedDraft();
          return;
        }
        clearSubmittedDraft();
        await sendPromptToClaude(targetConversation.id, t.chat.compactPromptText, {
          overrideConv: targetConversation,
        });
        return;
      }
    }

    if (!targetConversation) {
      setIsSubmittingDraft(true);
      setDraftError(null);
      try {
        const result = await submitDraftPrompt(trimmed, {
          requestedAgentName: draftAgentName,
        });
        if (result.ok) {
          clearSubmittedDraft();
          setDraftAgentName(null);
          setDraftError(null);
        } else if (result.error) {
          setDraftError(result.error);
        }
      } finally {
        setIsSubmittingDraft(false);
      }
      return;
    }

    clearSubmittedDraft();
    await sendPromptToClaude(targetConversation.id, trimmed, {
      overrideConv: targetConversation,
    });
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0B0B0D]">
      {/* Scrollable Conversation Area */}
      <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6 min-w-0 [overflow-anchor:auto]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeConversation?.id || 'draft'}
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.micro,
              ease: EASE_SETTLE,
            }}
            className="max-w-[840px] 2xl:max-w-[960px] w-full min-w-0 mx-auto space-y-5"
          >
            {messages.length === 0 ? (
              <motion.div
                key="chat-empty-state"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.base, ease: EASE_SETTLE }}
                className="pt-8 space-y-6"
              >
                <div className="space-y-1.5">
                  <h1 className="text-xl font-semibold tracking-tight text-[#F2F2F5]">
                    Claude Code
                  </h1>
                  <p className="text-sm text-[#9C9CA8]">{t.chat.subtitle}</p>
                </div>

                <AnimatePresence initial={false}>
                  {(bridgeStatus !== 'connected' || !claudeCliAvailable) && (
                    <motion.div
                      key="chat-bridge-warning"
                      {...getBannerMotion(prefersReducedMotion)}
                      className="rounded-lg bg-[#141418] border border-[#262630] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 text-xs text-[#9C9CA8]">
                        <AlertTriangle className="w-4 h-4 text-[#FF7A1A] shrink-0 mt-0.5" />
                        <div>
                          <div className="font-medium text-[#F2F2F5]">
                            {bridgeStatus !== 'connected'
                              ? t.chat.bridgeDisconnectedTitle
                              : t.chat.cliNotDetectedTitle}
                          </div>
                          <p className="text-[11px] text-[#6E6E7C] mt-0.5">
                            {t.chat.bridgeSetupHint}
                          </p>
                        </div>
                      </div>
                      <MotionButton
                        type="button"
                        variant="secondary"
                        onClick={() => setActiveTab('settings')}
                      >
                        {t.chat.openSettings}
                      </MotionButton>
                    </motion.div>
                  )}
                </AnimatePresence>

                <AnimatePresence initial={false}>
                  {draftError && !activeConversation && (
                    <motion.div
                      key="chat-draft-error-banner"
                      role="alert"
                      data-testid="chat-draft-error"
                      {...getBannerMotion(prefersReducedMotion)}
                      className="rounded-lg bg-[#241313] border border-[#6E2727] p-3 flex items-start justify-between gap-2.5 text-xs text-[#FCA5A5]"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F87171]" />
                        <span className="leading-relaxed break-words">{draftError}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDraftError(null)}
                        aria-label={t.chat.draftErrorDismiss}
                        className="p-0.5 rounded text-[#FCA5A5]/80 hover:text-[#FCA5A5] hover:bg-[#3A1919] transition-colors cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {t.starterPrompts.map((promptText, idx) => (
                    <motion.button
                      key={promptText}
                      type="button"
                      {...getListItemMotion(prefersReducedMotion, idx)}
                      whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                      onClick={() => setInput(promptText)}
                      className="text-left p-3 rounded-lg bg-[#141418] hover:bg-[#1B1B22] border border-[#262630] hover:border-[#343444] text-xs text-[#9C9CA8] hover:text-[#F2F2F5] transition-colors duration-150 cursor-pointer"
                    >
                      {promptText}
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            ) : (
              <AnimatePresence initial={false}>
              {messages.map((msg: ChatMessage, idx: number) => {
                const isUser = msg.role === 'user';
                const isLast = idx === messages.length - 1;
                const convId = activeConversation?.id || '';

                return (
                  <motion.div
                    key={msg.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.base,
                      ease: EASE_SETTLE,
                    }}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[92%] min-w-0 space-y-2.5 ${
                        isUser
                          ? 'bg-[#1B1B22] border border-[#262630] rounded-2xl rounded-tr-sm px-4 py-2.5 text-[#F2F2F5]'
                          : 'w-full text-[#F2F2F5]'
                      }`}
                    >
                      {!isUser && (
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E7C]">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#FF7A1A]">
                            {isRunning && isLast && (
                              <ConnectionStatusDot status="running" sizeClass="w-1.5 h-1.5" />
                            )}
                            <span>Claude Code</span>
                          </span>
                          <span className="font-mono">{msg.timestamp}</span>
                        </div>
                      )}

                      {/* Tool Executions */}
                      {!isUser && msg.toolTrace && msg.toolTrace.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.toolTrace.map((toolItem) => (
                            <motion.button
                              key={toolItem.id}
                              type="button"
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, scale: 0.95 }
                              }
                              animate={{ opacity: 1, scale: 1 }}
                              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                              transition={{
                                duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.fast,
                                ease: EASE_SETTLE,
                              }}
                              onClick={(e) =>
                                setInspectorTarget(
                                  {
                                    kind: 'tool',
                                    data: toolItem,
                                    conversationId: convId,
                                  },
                                  e.currentTarget
                                )
                              }
                              className={`inline-flex items-center gap-1.5 max-w-full min-w-0 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors duration-150 cursor-pointer ${
                                toolItem.status === 'error'
                                  ? 'bg-[#3A1919]/60 border-[#6E2A2A] hover:border-[#8C3737] text-[#FCA5A5]'
                                  : toolItem.status === 'running'
                                    ? 'bg-[#1A1614] border-[#FF7A1A]/50 text-[#F2F2F5]'
                                    : 'bg-[#141418] hover:bg-[#1B1B22] border-[#262630] hover:border-[#343444] text-[#9C9CA8] hover:text-[#F2F2F5]'
                              }`}
                            >
                              <AnimatePresence mode="wait" initial={false}>
                                <motion.span
                                  key={toolItem.status}
                                  {...getStatusSwapMotion(prefersReducedMotion)}
                                  className="inline-flex shrink-0"
                                >
                                  {toolItem.status === 'running' ? (
                                    <Loader2 className="w-3 h-3 text-[#FF7A1A] animate-spin" />
                                  ) : toolItem.status === 'error' ? (
                                    <AlertTriangle className="w-3 h-3 text-[#FCA5A5]" />
                                  ) : (
                                    <CheckCircle2 className="w-3 h-3 text-[#20B8A8]" />
                                  )}
                                </motion.span>
                              </AnimatePresence>
                              <span className="truncate max-w-[240px]">
                                {toolItem.summary}
                              </span>
                            </motion.button>
                          ))}
                        </div>
                      )}

                      {/* File Changes */}
                      {!isUser && msg.fileChanges && msg.fileChanges.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {msg.fileChanges.map((fc) => (
                            <motion.button
                              key={fc.id}
                              type="button"
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, scale: 0.95 }
                              }
                              animate={{ opacity: 1, scale: 1 }}
                              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
                              transition={{
                                duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.fast,
                                ease: EASE_SETTLE,
                              }}
                              onClick={(e) =>
                                setInspectorTarget(
                                  {
                                    kind: 'file',
                                    data: fc,
                                    conversationId: convId,
                                  },
                                  e.currentTarget
                                )
                              }
                              className="inline-flex items-center gap-1.5 max-w-full min-w-0 px-2.5 py-1 rounded-md bg-[#141418] hover:bg-[#1B1B22] border border-[#20B8A8]/35 hover:border-[#20B8A8]/65 text-[11px] font-mono text-[#5CE0D2] transition-colors duration-150 cursor-pointer"
                            >
                              <FileCode2 className="w-3 h-3 shrink-0" />
                              <span>{fc.fileName}</span>
                            </motion.button>
                          ))}
                        </div>
                      )}

                      {msg.content ? (
                        <div
                          className={`text-sm leading-relaxed whitespace-pre-wrap break-words ${
                            msg.isError
                              ? 'text-[#FCA5A5] bg-[#241313] border border-[#6E2727] rounded-lg px-3.5 py-2.5'
                              : ''
                          }`}
                        >
                          {msg.content}
                          {!isUser && isRunning && isLast && (
                            <motion.span
                              aria-hidden="true"
                              animate={
                                prefersReducedMotion
                                  ? { opacity: 1 }
                                  : { opacity: [1, 0.2, 1] }
                              }
                              transition={{
                                duration: 0.9,
                                repeat: prefersReducedMotion ? 0 : Infinity,
                                ease: 'easeInOut',
                              }}
                              className="inline-block w-1.5 h-4 ml-1 align-middle bg-[#FF7A1A]"
                            />
                          )}
                        </div>
                      ) : (
                        !isUser &&
                        isRunning && (
                          <div className="min-h-[20px] text-xs text-[#9C9CA8] inline-flex items-center gap-2.5">
                            <span className="inline-flex items-end gap-0.5 h-3" aria-hidden="true">
                              {[0, 1, 2].map((bar) => (
                                <motion.span
                                  key={bar}
                                  animate={
                                    prefersReducedMotion
                                      ? { scaleY: 0.65, opacity: 0.8 }
                                      : { scaleY: [0.35, 1, 0.35], opacity: [0.45, 1, 0.45] }
                                  }
                                  transition={{
                                    duration: 0.95,
                                    delay: bar * 0.14,
                                    repeat: prefersReducedMotion ? 0 : Infinity,
                                    ease: 'easeInOut',
                                  }}
                                  className="w-0.5 h-3 origin-bottom rounded-full bg-[#FF7A1A]"
                                />
                              ))}
                            </span>
                            <AnimatePresence mode="wait" initial={false}>
                              <motion.span
                                key={activeConversation?.currentStage || ''}
                                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 2 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -2 }}
                                transition={{
                                  duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.micro,
                                  ease: EASE_SETTLE,
                                }}
                              >
                                {activeConversation?.currentStage || ''}
                              </motion.span>
                            </AnimatePresence>
                          </div>
                        )
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}

          {/* Native Permission Prompt */}
          <AnimatePresence>
            {pendingPermission && activeConversation && (
              <motion.div
                key={pendingPermission.requestId}
                initial={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 6, scale: 0.985 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -4, scale: 0.985 }
                }
                transition={{
                  duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.base,
                  ease: EASE_SETTLE,
                }}
                className="rounded-lg bg-[#141418] border border-[#FF7A1A]/50 p-3.5 space-y-2.5 shadow-lg"
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-[#FF7A1A] shrink-0 mt-0.5" />
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#F2F2F5]">
                      {tf(t.chat.permissionRequiredTitle, {
                        tool: pendingPermission.toolName,
                      })}
                    </div>
                    <div className="text-[11px] font-mono text-[#9C9CA8] bg-[#0B0B0D] border border-[#262630] rounded px-2.5 py-1.5 break-all">
                      {pendingPermission.commandOrPath}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <MotionButton
                    type="button"
                    variant="danger"
                    onClick={() =>
                      respondToPermission(
                        activeConversation.id,
                        pendingPermission.requestId,
                        false
                      )
                    }
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{t.chat.deny}</span>
                  </MotionButton>
                  <MotionButton
                    type="button"
                    variant="primary"
                    onClick={() =>
                      respondToPermission(
                        activeConversation.id,
                        pendingPermission.requestId,
                        true
                      )
                    }
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>{t.chat.allow}</span>
                  </MotionButton>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

            <div ref={endRef} />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Minimal Composer Bar */}
      <div className="px-3 sm:px-6 pb-4 pt-2 shrink-0 min-w-0">
        <div className="max-w-[840px] 2xl:max-w-[960px] w-full min-w-0 mx-auto relative">
          {/* Slash command helper */}
          <AnimatePresence>
            {slashSuggestions.length > 0 && (
              <motion.div
                key="slash-suggestions"
                {...getPopoverMotion(prefersReducedMotion, 6)}
                className="absolute bottom-full mb-2 left-0 right-0 rounded-lg bg-[#141418] border border-[#262630] shadow-2xl overflow-hidden z-20"
              >
                {slashSuggestions.map((sc) => (
                  <button
                    key={sc.command}
                    type="button"
                    onClick={() => setInput(`${sc.command} `)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-[#1B1B22] transition-colors text-xs cursor-pointer"
                  >
                    <span className="font-mono text-[#FF7A1A] font-medium">
                      {sc.command}
                    </span>
                    <span className="text-[#9C9CA8] truncate">
                      {sc.localizedDescription}
                    </span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Optional @agent autocomplete */}
          <AnimatePresence>
            {agentMentionSuggestions.length > 0 && (
              <motion.div
                key="agent-suggestions"
                {...getPopoverMotion(prefersReducedMotion, 6)}
                className="absolute bottom-full mb-2 left-0 right-0 rounded-lg bg-[#141418] border border-[#262630] shadow-2xl overflow-hidden z-20"
              >
                {agentMentionSuggestions.map((ag) => (
                  <button
                    key={ag.id}
                    type="button"
                    onClick={() => setInput(`@${ag.name} `)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-[#1B1B22] transition-colors text-xs cursor-pointer"
                  >
                    <span className="font-mono text-[#8B78E6] font-medium inline-flex items-center gap-1.5">
                      <Bot className="w-3.5 h-3.5" />@{ag.name}
                    </span>
                    <span className="text-[#9C9CA8] truncate">{ag.description}</span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          <form
            onSubmit={handleSubmit}
            className="rounded-xl bg-[#141418] border border-[#262630] focus-within:border-[#FF7A1A]/70 transition-colors duration-150 p-2.5"
          >
            <textarea
              ref={textareaRef}
              rows={2}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (draftError) setDraftError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder={t.chat.inputPlaceholder}
              aria-label={t.chat.inputAria}
              data-testid="chat-composer-textarea"
              data-expanded={isExpanded ? 'true' : 'false'}
              className={`block w-full bg-transparent text-sm leading-5 text-[#F2F2F5] placeholder-[#6E6E7C] resize-none focus:outline-none px-1.5 py-1 transition-[height] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
                composerOverflow.shouldScroll ? 'overflow-y-auto' : 'overflow-y-hidden'
              }`}
            />

            <div className="pt-2 border-t border-[#262630]/80 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 text-[11px] text-[#9C9CA8] min-w-0 flex-wrap">
                <select
                  aria-label={t.chat.permissionModeAria}
                  value={settings.permissionPolicy}
                  onChange={(e) =>
                    selectPermissionMode(
                      e.target.value as typeof settings.permissionPolicy
                    )
                  }
                  className="bg-[#1B1B22] hover:bg-[#23232C] border border-[#262630] rounded px-2 py-0.5 text-[11px] text-[#F2F2F5] transition-colors cursor-pointer focus:outline-none"
                >
                  {CLAUDE_CODE_MODES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {t.modes[m.id]?.shortLabel || m.shortLabel}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={t.chat.optionalAgentAria}
                  value={activeConversation?.requestedAgentName ?? draftAgentName ?? ''}
                  onChange={(e) => {
                    const nextAgent = e.target.value || null;
                    if (activeConversation) {
                      setConversationRequestedAgent(activeConversation.id, nextAgent);
                    } else {
                      setDraftAgentName(nextAgent);
                    }
                  }}
                  className="bg-[#1B1B22] hover:bg-[#23232C] border border-[#262630] rounded px-2 py-0.5 text-[11px] text-[#9C9CA8] transition-colors cursor-pointer focus:outline-none max-w-[180px] truncate"
                >
                  <option value="">{t.chat.directClaudeCode}</option>
                  {enabledAgents.map((a) => (
                    <option key={a.id} value={a.name}>
                      {tf(t.chat.agentPrefix, { name: a.name })}
                    </option>
                  ))}
                </select>

                {activeConversation?.claudeSessionId && (
                  <span
                    className="hidden sm:inline font-mono text-[10px] text-[#20B8A8]"
                    title={tf(t.chat.resumeTitle, {
                      id: activeConversation.claudeSessionId,
                    })}
                  >
                    --resume
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 ml-auto">
                <AnimatePresence initial={false}>
                  {showExpandToggle && (
                    <motion.div
                      key="composer-expand-toggle"
                      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                      transition={{
                        duration: prefersReducedMotion ? 0.01 : MOTION_DURATION.micro,
                        ease: EASE_SETTLE,
                      }}
                      className="inline-flex shrink-0"
                    >
                      <StudioTooltip
                        content={isExpanded ? t.chat.collapseComposerAria : t.chat.expandComposerAria}
                        side="top"
                      >
                        <motion.button
                          type="button"
                          data-testid="chat-composer-expand-btn"
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={handleToggleExpand}
                          aria-expanded={isExpanded}
                          aria-label={
                            isExpanded ? t.chat.collapseComposerAria : t.chat.expandComposerAria
                          }
                          className="px-2 py-1 rounded-md bg-[#1B1B22] hover:bg-[#23232C] border border-[#262630] hover:border-[#343444] text-[11px] font-medium text-[#9C9CA8] hover:text-[#F2F2F5] inline-flex items-center gap-1 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#FF7A1A]"
                        >
                          {isExpanded ? (
                            <Minimize2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <Maximize2 className="w-3 h-3 shrink-0" />
                          )}
                          <span>
                            {isExpanded ? t.chat.collapseComposer : t.chat.expandComposer}
                          </span>
                        </motion.button>
                      </StudioTooltip>
                    </motion.div>
                  )}
                </AnimatePresence>

                {messages.length > 0 && !isRunning && activeConversation && (
                  <StudioTooltip content={t.chat.clearContext} side="top">
                    <motion.button
                      type="button"
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.9 }}
                      onClick={() => clearConversationContext(activeConversation.id)}
                      aria-label={t.chat.clearContext}
                      className="p-1.5 rounded-md text-[#6E6E7C] hover:text-[#F2F2F5] hover:bg-[#1B1B22] transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </motion.button>
                  </StudioTooltip>
                )}

                <AnimatePresence mode="wait" initial={false}>
                  {isRunning && activeConversation ? (
                    <motion.button
                      key="stop-btn"
                      type="button"
                      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                      transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_TACTILE}
                      onClick={() => stopActiveRun(activeConversation.id)}
                      aria-label={t.chat.stopClaudeAria}
                      className="px-2.5 py-1.5 rounded-md bg-[#3A1919] hover:bg-[#4E2020] text-[#FCA5A5] text-xs font-medium inline-flex items-center gap-1 transition-colors cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>{t.chat.stopExecution}</span>
                    </motion.button>
                  ) : (
                    <motion.button
                      key="send-btn"
                      type="submit"
                      disabled={!input.trim() || isSubmittingDraft}
                      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.94 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
                      whileHover={
                        prefersReducedMotion || !input.trim() || isSubmittingDraft
                          ? undefined
                          : { scale: 1.05 }
                      }
                      whileTap={
                        prefersReducedMotion || !input.trim() || isSubmittingDraft
                          ? undefined
                          : { scale: 0.94 }
                      }
                      transition={prefersReducedMotion ? { duration: 0.01 } : SPRING_TACTILE}
                      aria-label={t.chat.sendPromptAria}
                      title={tf(t.chat.sendPromptTitle, { mode: activeModeLabel })}
                      className="p-1.5 rounded-md bg-[#FF7A1A] hover:bg-[#FF8E3D] text-[#0B0B0D] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                    >
                      {isSubmittingDraft ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <ArrowUp className="w-4 h-4" />
                      )}
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
