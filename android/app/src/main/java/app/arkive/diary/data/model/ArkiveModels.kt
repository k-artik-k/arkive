package app.arkive.diary.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

@Serializable
data class AuthUser(
    val id: String = "",
    val email: String = "",
)

@Serializable
data class ReminderPref(
    val enabled: Boolean = false,
    val time: String = "22:00",
    val phrase: String = "diary rayu bro",
    val skipIfPostedToday: Boolean = true,
    val browserNotifications: Boolean = false,
)

@Serializable
data class UserPreferences(
    val theme: String = "slate",
    val accentColor: String = "#b94d3f",
    val readingFont: String = "sans",
    val readingWidth: String = "standard",
    val autoLockMinutes: Int = 5,
    val reminder: ReminderPref = ReminderPref(),
)

@Serializable
data class Profile(
    val id: String = "",
    val username: String = "",
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    val email: String = "",
    @SerialName("has_password") val hasPassword: Boolean = false,
    @SerialName("has_app_pin") val hasAppPin: Boolean = false,
    @SerialName("has_recovery_code") val hasRecoveryCode: Boolean = false,
    @SerialName("recovery_public_key") val recoveryPublicKey: String? = null,
    val preferences: UserPreferences = UserPreferences(),
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class AuthSessionResponse(
    val user: AuthUser? = null,
    val profile: Profile? = null,
    val token: String? = null,
)

@Serializable
data class ProfileEnvelope(
    val profile: Profile? = null,
    @SerialName("recovery_code") val recoveryCode: String? = null,
)

@Serializable
data class Tag(
    val id: String = "",
    @SerialName("user_id") val userId: String = "",
    val name: String = "",
    @SerialName("pill_color") val pillColor: String = "#2a2024",
    @SerialName("text_color") val textColor: String = "#e8c4ca",
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class Space(
    val id: String = "",
    @SerialName("user_id") val userId: String = "",
    val name: String = "",
    val icon: String = "",
    @SerialName("tag_id") val tagId: String? = null,
    @SerialName("tag_name") val tagName: String? = null,
    @SerialName("show_in_menu") val showInMenu: Boolean = true,
    @SerialName("show_calendar") val showCalendar: Boolean = true,
    @SerialName("share_link") val shareLink: String? = null,
    @SerialName("my_role") val myRole: String = "owner",
    val hidden: Boolean = false,
    val muted: Boolean = false,
    @SerialName("unread_count") val unreadCount: Int = 0,
    @SerialName("pending_delete_count") val pendingDeleteCount: Int = 0,
    @SerialName("member_count") val memberCount: Int = 0,
    @SerialName("is_shared") val isShared: Boolean = false,
    @SerialName("has_dated_posts") val hasDatedPosts: Boolean = false,
    @SerialName("dated_count") val datedCount: Int = 0,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class SpaceRef(
    val id: String = "",
    val name: String = "",
    val icon: String = "",
    @SerialName("share_link") val shareLink: String? = null,
    @SerialName("user_id") val userId: String? = null,
)

@Serializable
data class PostTagJoin(
    @SerialName("tag_id") val tagId: String = "",
    val tags: Tag? = null,
)

@Serializable
data class AuthorInfo(
    val id: String = "",
    val username: String = "",
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
)

@Serializable
data class BacklinkItem(
    val id: String = "",
    val title: String = "",
    @SerialName("date_tag") val dateTag: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("space_id") val spaceId: String? = null,
)

@Serializable
data class PostReaction(
    val emoji: String = "",
    val count: Int = 0,
    val mine: Boolean = false,
)

@Serializable
data class PostComment(
    val id: String = "",
    @SerialName("post_id") val postId: String = "",
    @SerialName("user_id") val userId: String = "",
    val body: String = "",
    @SerialName("created_at") val createdAt: String = "",
    val author: AuthorInfo? = null,
)

@Serializable
data class DeleteRequestSummary(
    val id: String = "",
    @SerialName("post_id") val postId: String = "",
    @SerialName("space_id") val spaceId: String = "",
    @SerialName("post_title") val postTitle: String = "",
    @SerialName("requested_by") val requestedBy: String = "",
    val requester: AuthorInfo? = null,
    val status: String = "pending",
    @SerialName("required_count") val requiredCount: Int = 0,
    @SerialName("approved_count") val approvedCount: Int = 0,
    @SerialName("approved_users") val approvedUsers: List<AuthorInfo> = emptyList(),
    @SerialName("pending_users") val pendingUsers: List<AuthorInfo> = emptyList(),
    @SerialName("my_vote") val myVote: String? = null,
    @SerialName("can_vote") val canVote: Boolean = false,
    @SerialName("can_cancel") val canCancel: Boolean = false,
)

@Serializable
data class EditorCandidate(
    val id: String = "",
    val username: String = "",
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("space_role") val spaceRole: String = "reader",
    @SerialName("can_edit") val canEdit: Boolean = false,
    val inherited: Boolean = false,
)

@Serializable
data class PostEditorsResponse(
    @SerialName("can_manage") val canManage: Boolean = false,
    val members: List<EditorCandidate> = emptyList(),
    @SerialName("editor_ids") val editorIds: List<String> = emptyList(),
)

@Serializable
data class BlockedUser(
    val id: String = "",
    val username: String = "",
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class BlockedUsersResponse(val blocked: List<BlockedUser> = emptyList())

@Serializable
data class AchievementItem(
    val id: String = "",
    val title: String = "",
    val description: String = "",
    val metric: String = "",
    val target: Int = 1,
    val progress: Int = 0,
    val unlocked: Boolean = false,
    val icon: String = "star",
)

@Serializable
data class Post(
    val id: String = "",
    @SerialName("user_id") val userId: String = "",
    val title: String = "",
    val subtitle: String = "",
    val body: String = "",
    @SerialName("is_markdown") val isMarkdown: Boolean = false,
    @SerialName("is_draft") val isDraft: Boolean = false,
    @SerialName("is_pinned") val isPinned: Boolean = false,
    @SerialName("passphrase_hash") val passphraseHash: String? = null,
    @SerialName("encrypted_body") val encryptedBody: String? = null,
    @SerialName("recovery_key_wrap") val recoveryKeyWrap: String? = null,
    @SerialName("has_recovery") val hasRecovery: Boolean = false,
    @SerialName("date_tag") val dateTag: String? = null,
    @SerialName("vanish_at") val vanishAt: String? = null,
    @SerialName("unlock_at") val unlockAt: String? = null,
    @SerialName("scheduled_at") val scheduledAt: String? = null,
    @SerialName("published_at") val publishedAt: String? = null,
    @SerialName("is_time_locked") val isTimeLocked: Boolean = false,
    @SerialName("is_scheduled") val isScheduled: Boolean = false,
    @SerialName("deleted_at") val deletedAt: String? = null,
    @SerialName("space_id") val spaceId: String? = null,
    @SerialName("last_edited_by") val lastEditedBy: String? = null,
    @SerialName("last_edited_at") val lastEditedAt: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("updated_at") val updatedAt: String = "",
    val spaces: SpaceRef? = null,
    @SerialName("post_tags") val postTags: List<PostTagJoin> = emptyList(),
    val author: AuthorInfo? = null,
    val editor: AuthorInfo? = null,
    val backlinks: List<BacklinkItem> = emptyList(),
    val reactions: List<PostReaction> = emptyList(),
    val comments: List<PostComment> = emptyList(),
    @SerialName("can_interact") val canInteract: Boolean = false,
    @SerialName("can_edit") val canEdit: Boolean = false,
    @SerialName("can_manage_editors") val canManageEditors: Boolean = false,
    val editors: List<AuthorInfo> = emptyList(),
    @SerialName("delete_request") val deleteRequest: DeleteRequestSummary? = null,
    @SerialName("space_role") val spaceRole: String? = null,
)

@Serializable
data class PostsFeedResponse(
    val posts: List<Post> = emptyList(),
    val hasMore: Boolean = false,
    val pinnedPosts: List<Post> = emptyList(),
    val totalCount: Int = 0,
    val unreadCount: Int = 0,
    @SerialName("lastReadAt") val lastReadAt: String? = null,
    @SerialName("myRole") val myRole: String = "owner",
    val pendingDeleteRequests: List<DeleteRequestSummary> = emptyList(),
)

@Serializable
data class PostEnvelope(val post: Post? = null)

@Serializable
data class SpacesResponse(
    val owned: List<Space> = emptyList(),
    val shared: List<Space> = emptyList(),
)

@Serializable
data class SpaceEnvelope(val space: Space? = null)

@Serializable
data class TagsResponse(val tags: List<Tag> = emptyList())

@Serializable
data class TagEnvelope(val tag: Tag? = null)

@Serializable
data class SpaceMember(
    val id: String = "",
    @SerialName("space_id") val spaceId: String = "",
    @SerialName("member_username") val memberUsername: String = "",
    val role: String = "reader",
    @SerialName("profile_id") val profileId: String? = null,
    @SerialName("display_name") val displayName: String? = null,
    @SerialName("avatar_url") val avatarUrl: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class SpaceMembersResponse(val members: List<SpaceMember> = emptyList())

@Serializable
data class SpaceMemberEnvelope(val member: SpaceMember? = null)

@Serializable
data class CalendarPost(
    val id: String = "",
    val title: String = "",
    val subtitle: String = "",
    val preview: String = "",
    @SerialName("date_tag") val dateTag: String = "",
    @SerialName("space_id") val spaceId: String? = null,
    @SerialName("is_shared") val isShared: Boolean = false,
    @SerialName("is_locked") val isLocked: Boolean = false,
    @SerialName("is_time_locked") val isTimeLocked: Boolean = false,
    @SerialName("unlock_at") val unlockAt: String? = null,
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class CalendarStats(
    val totalEntries: Int = 0,
    val activeDays: Int = 0,
    val longestStreak: Int = 0,
)

@Serializable
data class CalendarResponse(
    val posts: List<CalendarPost> = emptyList(),
    val years: List<Int> = emptyList(),
    val activeYears: List<Int> = emptyList(),
    val stats: CalendarStats = CalendarStats(),
)

@Serializable
data class MomentumDay(
    val date: String = "",
    val count: Int = 0,
)

@Serializable
data class MomentumResponse(
    val today: String = "",
    val todayCount: Int = 0,
    val postedToday: Boolean = false,
    val currentStreak: Int = 0,
    val longestStreak: Int = 0,
    val monthEntries: Int = 0,
    val weekEntries: Int = 0,
    val totalEntries: Int = 0,
    val activeDaysTotal: Int = 0,
    val achievements: List<AchievementItem> = emptyList(),
    val nextMilestone: AchievementItem? = null,
    val last7: List<MomentumDay> = emptyList(),
)

@Serializable
data class GalleryPhoto(
    val src: String = "",
    val postId: String = "",
    val title: String = "",
    val date: String = "",
)

@Serializable
data class GalleryResponse(
    val photos: List<GalleryPhoto> = emptyList(),
    val page: Int = 0,
    val hasMore: Boolean = false,
)

@Serializable
data class PersonSpaceSummary(
    val id: String = "",
    val name: String = "",
    val icon: String = "",
)

@Serializable
data class PersonSummary(
    val id: String = "",
    val username: String = "",
    val displayName: String = "",
    val avatarUrl: String = "",
    val spaceCount: Int = 0,
    val spaces: List<PersonSpaceSummary> = emptyList(),
)

@Serializable
data class PeopleResponse(val people: List<PersonSummary> = emptyList())

@Serializable
data class PostTemplate(
    val id: String = "",
    val name: String = "",
    val subtitle: String = "",
    val body: String = "",
    val builtin: Boolean = false,
)

@Serializable
data class TemplatesResponse(val templates: List<PostTemplate> = emptyList())

@Serializable
data class TemplateEnvelope(val template: PostTemplate? = null)

@Serializable
data class ActivityLog(
    val id: String = "",
    val action: String = "",
    val detail: String = "",
    @SerialName("created_at") val createdAt: String = "",
)

@Serializable
data class ActivityResponse(val logs: List<ActivityLog> = emptyList())

@Serializable
data class OnThisDayResponse(
    val posts: List<Post> = emptyList(),
    val monthDay: String = "",
)

@Serializable
data class PostIdsResponse(val ids: List<String> = emptyList())

@Serializable
data class LinkCandidate(
    val id: String = "",
    val title: String = "",
    @SerialName("date_tag") val dateTag: String? = null,
    @SerialName("created_at") val createdAt: String = "",
    @SerialName("space_id") val spaceId: String? = null,
)

@Serializable
data class LinkCandidatesResponse(val posts: List<LinkCandidate> = emptyList())

@Serializable
data class MediaUploadResponse(
    val url: String = "",
    @SerialName("content_type") val contentType: String = "",
)

@Serializable
data class RecoverCekResponse(val cek: String = "")

@Serializable
data class CommentEnvelope(val comment: PostComment? = null)

@Serializable
data class ReactionToggleResponse(val reactions: List<PostReaction> = emptyList())

@Serializable
data class VanishDueResponse(val posts: List<Post> = emptyList())

@Serializable
data class ExportPayload(
    val version: Int = 2,
    @SerialName("exported_at") val exportedAt: String = "",
    val posts: List<JsonObject> = emptyList(),
    val tags: List<JsonObject> = emptyList(),
    val spaces: List<JsonObject> = emptyList(),
    @SerialName("post_tags") val postTags: JsonArray = JsonArray(emptyList()),
)

@Serializable
data class ImportCounts(
    val tags: Int = 0,
    val spaces: Int = 0,
    val posts: Int = 0,
)

@Serializable
data class ImportResponse(
    val ok: Boolean = false,
    val imported: ImportCounts = ImportCounts(),
    val skipped: ImportCounts = ImportCounts(),
)

@Serializable
data class DeletePostResponse(
    val ok: Boolean = true,
    @SerialName("pending_approval") val pendingApproval: Boolean = false,
    @SerialName("delete_request") val deleteRequest: DeleteRequestSummary? = null,
    val trashed: Boolean = false,
    @SerialName("removed_from_space") val removedFromSpace: Boolean = false,
    val permanent: Boolean = false,
)

@Serializable
data class DeleteRespondResponse(
    val ok: Boolean = true,
    val deleted: Boolean = false,
    val status: String = "",
    @SerialName("delete_request") val deleteRequest: DeleteRequestSummary? = null,
)

@Serializable
data class OkResponse(
    val ok: Boolean = true,
    val message: String? = null,
    @SerialName("pending_approval_count") val pendingApprovalCount: Int = 0,
)

@Serializable
data class OfflineFeedSnapshot(
    val profile: Profile? = null,
    val posts: List<Post> = emptyList(),
    val pinnedPosts: List<Post> = emptyList(),
    val tags: List<Tag> = emptyList(),
    val ownedSpaces: List<Space> = emptyList(),
    val sharedSpaces: List<Space> = emptyList(),
    val momentum: MomentumResponse? = null,
)

@Serializable
data class OfflineQuickOutboxItem(
    val id: String = "",
    val title: String = "",
    val bodyHtml: String = "",
    val dateTag: String = "",
    val createdAt: String = "",
    val quickThought: Boolean = true,
    val spaceId: String? = null,
)
