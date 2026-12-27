import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../../../../core/errors/failure_copy.dart';
import '../../../../core/features/feature_gate.dart';
import '../../../../core/features/feature_switches.dart';
import '../../../../core/formatting/kaaj_format.dart';
import '../../../../core/localization/kaaj_localizations.dart';
import '../../../../core/routing/app_router.dart';
import '../../../../core/routing/leave_screen.dart';
import '../../../../core/routing/route_arguments.dart';
import '../../../../core/security/secure_screen.dart';
import '../../../../core/theme/app_theme.dart';
import '../../../../core/widgets/k_localized_text.dart';
import '../../../../core/widgets/k_network_image.dart';
import '../../../../core/widgets/load_more.dart';
import '../../domain/chat_models.dart';
import '../controllers/chat_providers.dart';

class ChatListScreen extends ConsumerStatefulWidget {
  const ChatListScreen({super.key});

  @override
  ConsumerState<ChatListScreen> createState() => _ChatListScreenState();
}

class _ChatListScreenState extends ConsumerState<ChatListScreen> {
  final _more = MorePages<ConversationSummary>();

  @override
  Widget build(BuildContext context) {
    final conversations = ref.watch(conversationsProvider);
    return Scaffold(
      appBar: AppBar(title: const KLocalizedText('বার্তা')),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(conversationsProvider.future),
        child: conversations.when(
          loading: () => const Center(child: CircularProgressIndicator()),
          error: (_, _) => ListView(
            children: [
              const SizedBox(height: 180),
              Center(
                child: FilledButton.icon(
                  onPressed: () => ref.invalidate(conversationsProvider),
                  icon: const Icon(Icons.refresh),
                  label: const KLocalizedText('আবার চেষ্টা করুন'),
                ),
              ),
            ],
          ),
          data: (firstPage) {
            final items = _more.merge(firstPage);
            final hasMore = _more.hasMore;
            return items.isEmpty
                ? ListView(
                    children: const [
                      SizedBox(height: 180),
                      Icon(Icons.forum_outlined, size: 56),
                      SizedBox(height: KSpacing.md),
                      Center(
                        child: KLocalizedText(
                          'কাজে আবেদন বা বুকিং হলে আলোচনা শুরু হবে।',
                        ),
                      ),
                    ],
                  )
                : ListView.separated(
                    padding: const EdgeInsets.all(KSpacing.md),
                    itemCount: items.length + (hasMore ? 1 : 0),
                    separatorBuilder: (_, _) =>
                        const SizedBox(height: KSpacing.sm),
                    itemBuilder: (context, index) => index < items.length
                        ? _ConversationCard(item: items[index])
                        : LoadMoreButton(
                            key: const ValueKey('conversations-load-more'),
                            loading: _more.loading,
                            failed: _more.failed,
                            onPressed: () => _more.loadNext(
                              (cursor) => ref
                                  .read(chatRepositoryProvider)
                                  .conversations(cursor: cursor),
                              () {
                                if (mounted) setState(() {});
                              },
                            ),
                          ),
                  );
          },
        ),
      ),
    );
  }
}

class _ConversationCard extends StatelessWidget {
  const _ConversationCard({required this.item});
  final ConversationSummary item;

  @override
  Widget build(BuildContext context) => Card(
    margin: EdgeInsets.zero,
    child: ListTile(
      contentPadding: const EdgeInsets.all(KSpacing.md),
      leading: CircleAvatar(
        child: Text(item.otherName.characters.firstOrNull ?? 'K'),
      ),
      title: Row(
        children: [
          Expanded(
            child: Text(
              item.otherName,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ),
          if (item.unreadCount > 0)
            Badge(label: KLocalizedText('${item.unreadCount}')),
        ],
      ),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SizedBox(height: 4),
          Text(
            item.jobTitle,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(color: KColors.primary),
          ),
          Text(
            _preview(context, item.lastMessage),
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
        ],
      ),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => context.push(
        AppRoutes.chatThread(item.id),
        extra: ChatThreadArgs(
          jobTitle: item.jobTitle,
          otherName: item.otherName,
          otherUserId: item.otherUserId,
        ),
      ),
    ),
  );
}

class ChatThreadScreen extends ConsumerStatefulWidget {
  const ChatThreadScreen({
    required this.conversationId,
    this.jobTitle,
    this.otherName,
    this.otherUserId,
    super.key,
  });

  final String conversationId;

  /// Absent when the thread was opened from a deep link rather than the list.
  final String? jobTitle;
  final String? otherName;
  final String? otherUserId;

  @override
  ConsumerState<ChatThreadScreen> createState() => _ChatThreadScreenState();
}

class _ChatThreadScreenState extends ConsumerState<ChatThreadScreen> {
  final input = TextEditingController();
  final scroll = ScrollController();

  /// Resolved in build: from the route, else the conversation list, else
  /// the messages (a thread opened from a notification has no route data).
  String? _otherUserId;
  String? _otherName;
  bool _isGroup = false;

  @override
  void dispose() {
    input.dispose();
    scroll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = ref.watch(chatThreadProvider(widget.conversationId));
    ref.listen(chatThreadProvider(widget.conversationId), (_, _) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _scrollToBottom());
    });
    final summary = ref
        .watch(conversationSummaryProvider(widget.conversationId))
        .valueOrNull;
    _isGroup = summary?.isGroup ?? false;
    _otherName = widget.otherName ?? summary?.otherName;
    _otherUserId = _isGroup
        ? null
        : widget.otherUserId ??
              summary?.otherUserId ??
              state.messages
                  .where((m) => !m.isMine && m.senderUserId != null)
                  .firstOrNull
                  ?.senderUserId;
    final subjectType = summary?.subjectType;
    final subjectId = summary?.subjectId;
    final names = _isGroup && subjectType != null && subjectId != null
        ? ref
                  .watch(
                    groupMemberNamesProvider((
                      type: subjectType,
                      id: subjectId,
                    )),
                  )
                  .valueOrNull ??
              const <String, String>{}
        : const <String, String>{};
    final participants = summary?.participantCount;
    Widget bubble(ChatMessage message) => _MessageBubble(
      message: message,
      senderName: _isGroup && !message.isMine
          ? names[message.senderUserId] ??
                KaajLocalizations.text(context, 'গ্রুপের সদস্য')
          : null,
      onReport: !message.isMine && message.delivery == ChatDelivery.sent
          ? () => context.push(AppRoutes.report('MESSAGE', message.id))
          : null,
    );
    // Identity documents may be discussed here: no screenshots.
    return SecureScreen(
      child: Scaffold(
        appBar: AppBar(
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                _otherName ??
                    KaajLocalizations.text(context, 'KAAJ ব্যবহারকারী'),
                style: const TextStyle(fontSize: 18),
              ),
              if (_isGroup && participants != null)
                Text(
                  KFormat.members(context, participants),
                  key: const ValueKey('chat-participants'),
                  style: const TextStyle(fontSize: 12),
                ),
            ],
          ),
          actions: [
            PopupMenuButton<String>(
              key: const ValueKey('chat-menu'),
              onSelected: _menu,
              itemBuilder: (_) => [
                // A group has no single person to report or block; report
                // a message by holding it instead.
                if (!_isGroup)
                  const PopupMenuItem(
                    value: 'report',
                    child: KLocalizedText('রিপোর্ট করুন'),
                  ),
                if (!_isGroup && _otherUserId != null)
                  const PopupMenuItem(
                    value: 'block',
                    child: KLocalizedText('ব্যবহারকারীকে ব্লক করুন'),
                  ),
                if (_isGroup)
                  const PopupMenuItem(
                    enabled: false,
                    value: 'hint',
                    child: KLocalizedText(
                      'কোনো বার্তা রিপোর্ট করতে সেটি চেপে ধরুন',
                    ),
                  ),
              ],
            ),
          ],
        ),
        body: Column(
          children: [
            Container(
              width: double.infinity,
              color: KColors.surfaceAlt,
              padding: const EdgeInsets.symmetric(
                horizontal: KSpacing.md,
                vertical: KSpacing.sm,
              ),
              child: Row(
                children: [
                  Icon(
                    _isGroup ? Icons.groups_outlined : Icons.work_outline,
                    color: KColors.primary,
                  ),
                  const SizedBox(width: KSpacing.sm),
                  Expanded(
                    child: Text(
                      widget.jobTitle ??
                          summary?.jobTitle ??
                          KaajLocalizations.text(context, 'কাজের আলোচনা'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleSmall,
                    ),
                  ),
                ],
              ),
            ),
            Container(
              width: double.infinity,
              color: Colors.amber.shade50,
              padding: const EdgeInsets.all(KSpacing.sm),
              child: const Row(
                children: [
                  Icon(Icons.shield_outlined, size: 20),
                  SizedBox(width: KSpacing.sm),
                  Expanded(
                    child: KLocalizedText(
                      'সুরক্ষিত থাকতে আলোচনা ও পেমেন্ট KAAJ-এর ভেতরে রাখুন।',
                    ),
                  ),
                ],
              ),
            ),
            if (state.failure != null || state.error != null)
              MaterialBanner(
                key: const ValueKey('chat-error'),
                content: Text(
                  state.failure != null
                      ? failureText(
                          context,
                          state.failure!,
                          state.error ?? 'চ্যাটে সমস্যা হয়েছে।',
                        )
                      : KaajLocalizations.text(context, state.error!),
                ),
                actions: [
                  TextButton(
                    onPressed: () => ref
                        .read(
                          chatThreadProvider(widget.conversationId).notifier,
                        )
                        .dismissError(),
                    child: const KLocalizedText('ঠিক আছে'),
                  ),
                ],
              ),
            Expanded(
              child: state.loading
                  ? const Center(child: CircularProgressIndicator())
                  : state.messages.isEmpty
                  ? const Center(
                      child: KLocalizedText('নিরাপদ আলোচনা শুরু করুন।'),
                    )
                  : ListView.builder(
                      controller: scroll,
                      padding: const EdgeInsets.all(KSpacing.md),
                      itemCount:
                          state.messages.length + (state.hasEarlier ? 1 : 0),
                      itemBuilder: (context, index) {
                        if (state.hasEarlier) {
                          if (index == 0) {
                            return Center(
                              child: state.loadingEarlier
                                  ? const Padding(
                                      padding: EdgeInsets.all(KSpacing.sm),
                                      child: CircularProgressIndicator(),
                                    )
                                  : TextButton.icon(
                                      key: const ValueKey('chat-load-earlier'),
                                      onPressed: () => ref
                                          .read(
                                            chatThreadProvider(
                                              widget.conversationId,
                                            ).notifier,
                                          )
                                          .loadEarlier(),
                                      icon: const Icon(Icons.history),
                                      label: const KLocalizedText(
                                        'আগের বার্তা দেখুন',
                                      ),
                                    ),
                            );
                          }
                          return bubble(state.messages[index - 1]);
                        }
                        return bubble(state.messages[index]);
                      },
                    ),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(
                  KSpacing.sm,
                  KSpacing.xs,
                  KSpacing.sm,
                  KSpacing.sm,
                ),
                child: !ref.featureOn(AppFeature.chat)
                    ? const Padding(
                        key: ValueKey('chat-off'),
                        padding: EdgeInsets.all(KSpacing.sm),
                        child: FeatureOffText(),
                      )
                    : Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          IconButton(
                            tooltip: KaajLocalizations.text(
                              context,
                              'ছবি পাঠান',
                            ),
                            onPressed: state.sendingImage ? null : _pickImage,
                            icon: state.sendingImage
                                ? const SizedBox.square(
                                    dimension: 22,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  )
                                : const Icon(Icons.image_outlined),
                          ),
                          Expanded(
                            child: TextField(
                              controller: input,
                              minLines: 1,
                              maxLines: 4,
                              maxLength: 4000,
                              buildCounter:
                                  (
                                    _, {
                                    required currentLength,
                                    required isFocused,
                                    maxLength,
                                  }) => null,
                              decoration: InputDecoration(
                                hintText: KaajLocalizations.text(
                                  context,
                                  'বার্তা লিখুন',
                                ),
                                border: OutlineInputBorder(),
                              ),
                              onSubmitted: (_) => _send(),
                            ),
                          ),
                          const SizedBox(width: KSpacing.xs),
                          IconButton.filled(
                            style: IconButton.styleFrom(
                              foregroundColor: KColors.onPrimary,
                            ),
                            tooltip: KaajLocalizations.text(context, 'পাঠান'),
                            onPressed: _send,
                            icon: const Icon(Icons.send_rounded),
                          ),
                        ],
                      ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _send() {
    final value = input.text;
    if (value.trim().isEmpty) return;
    input.clear();
    ref
        .read(chatThreadProvider(widget.conversationId).notifier)
        .sendText(value);
  }

  Future<void> _pickImage() async {
    final image = await ImagePicker().pickImage(source: ImageSource.gallery);
    if (image == null) return;
    await ref
        .read(chatThreadProvider(widget.conversationId).notifier)
        .sendImage(await image.readAsBytes());
  }

  Future<void> _menu(String action) async {
    final otherUserId = _otherUserId;
    if (action == 'block' && otherUserId != null) {
      final name =
          _otherName ?? KaajLocalizations.text(context, 'KAAJ ব্যবহারকারী');
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(
            KaajLocalizations.isEnglish(dialogContext)
                ? 'Block $name?'
                : '$nameকে ব্লক করবেন?',
          ),
          content: const KLocalizedText(
            'ব্লক করলে আপনারা একে অপরকে বার্তা পাঠাতে, কাজ দেখতে বা আবেদন করতে পারবেন না। সেটিংসের "ব্লক করা ব্যবহারকারী" থেকে পরে আনব্লক করা যাবে।',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const KLocalizedText('বাতিল'),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: KColors.danger),
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const KLocalizedText('ব্লক করুন'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
      try {
        await ref.read(chatRepositoryProvider).blockUser(otherUserId);
        ref.invalidate(conversationsProvider);
        if (!mounted) return;
        // Said on the screen the person returns to, so it is not lost
        // when this thread closes.
        final messenger = ScaffoldMessenger.of(context);
        final done = KaajLocalizations.text(
          context,
          'ব্লক করা হয়েছে। সেটিংস থেকে আনব্লক করতে পারবেন।',
        );
        context.leaveScreen(AppRoutes.conversations);
        messenger.showSnackBar(SnackBar(content: Text(done)));
      } on Object catch (error) {
        if (mounted) {
          showFailureSnack(
            context,
            error,
            'ব্লক করা যায়নি। আবার চেষ্টা করুন।',
          );
        }
      }
      return;
    }
    if (action == 'report') {
      if (mounted) {
        await context.push(
          AppRoutes.report('CONVERSATION', widget.conversationId),
        );
      }
    }
  }

  void _scrollToBottom() {
    if (scroll.hasClients) {
      scroll.animateTo(
        scroll.position.maxScrollExtent,
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOut,
      );
    }
  }
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({required this.message, this.senderName, this.onReport});
  final ChatMessage message;

  /// Shown above other people's messages in a group chat.
  final String? senderName;

  /// Long press reports this message (others' delivered messages only).
  final VoidCallback? onReport;

  @override
  Widget build(BuildContext context) {
    if (message.type == 'SYSTEM') {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: KSpacing.sm),
        child: KLocalizedText(
          message.body ?? '',
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodySmall,
        ),
      );
    }
    final ink = message.isMine ? KColors.onPrimary : KColors.textPrimary;
    return Align(
      alignment: message.isMine ? Alignment.centerRight : Alignment.centerLeft,
      child: GestureDetector(
        onLongPress: onReport == null ? null : () => _confirmReport(context),
        child: Container(
          constraints: const BoxConstraints(maxWidth: 310),
          margin: const EdgeInsets.only(bottom: KSpacing.sm),
          padding: const EdgeInsets.all(KSpacing.sm),
          decoration: BoxDecoration(
            color: message.isMine ? KColors.primary : KColors.surfaceAlt,
            borderRadius: BorderRadius.circular(16),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (senderName != null)
                Text(
                  senderName!,
                  style: Theme.of(context).textTheme.labelMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              if (message.attachmentUrl != null)
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: KNetworkImage(
                    url: message.attachmentUrl!,
                    width: 240,
                    height: 180,
                  ),
                ),
              if (message.body?.isNotEmpty == true)
                Text(message.body!, style: TextStyle(color: ink)),
              if (message.safetyWarning) ...[
                const SizedBox(height: KSpacing.xs),
                KLocalizedText(
                  'পেমেন্ট KAAJ-এ রাখুন—তাহলে সহায়তা ও সুরক্ষা পাবেন।',
                  style: TextStyle(color: ink, fontWeight: FontWeight.w600),
                ),
              ],
              if (message.isMine && message.delivery != ChatDelivery.sent)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(
                    switch (message.delivery) {
                      ChatDelivery.sending => KaajLocalizations.text(
                        context,
                        'পাঠানো হচ্ছে…',
                      ),
                      ChatDelivery.refused => failureText(
                        context,
                        message.refusal ?? Object(),
                        'বার্তাটি পাঠানো হয়নি। আর চেষ্টা করা হবে না।',
                      ),
                      _ => KaajLocalizations.text(
                        context,
                        'পাঠানো যায়নি—সংযোগ হলে আবার চেষ্টা হবে',
                      ),
                    },
                    key: ValueKey('delivery-${message.delivery.name}'),
                    style: TextStyle(color: ink, fontSize: 11),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _confirmReport(BuildContext context) async {
    final report = await showModalBottomSheet<bool>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: ListTile(
          key: const ValueKey('report-message'),
          leading: const Icon(Icons.flag_outlined),
          title: const KLocalizedText('এই বার্তা রিপোর্ট করুন'),
          onTap: () => Navigator.pop(sheetContext, true),
        ),
      ),
    );
    if (report == true) onReport?.call();
  }
}

String _preview(BuildContext context, ChatMessage? message) {
  if (message == null) {
    return KaajLocalizations.text(context, 'আলোচনা শুরু করুন');
  }
  if (message.type == 'IMAGE') {
    return '📷 ${KaajLocalizations.text(context, 'ছবি')}';
  }
  return message.body ?? KaajLocalizations.text(context, 'বার্তা');
}
