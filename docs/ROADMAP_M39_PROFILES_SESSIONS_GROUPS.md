# M39 Profiles, Multi-Session Accounts & Community Group Co-Creation

Delivers uploaded profile photos, multi-device session visibility, and community
groups that co-create Mochi Studio worlds together.

## Scope & Contracts

| Component | Contract | Files |
| --- | --- | --- |
| Profile Photo Upload | Square-cropped PNG upload (max 256 px), R2-backed `users.avatar_url`, explicit reset to clear the photo; the uploaded photo overrides the procedural 3D avatar snapshot everywhere the user is shown | `mochi-cloud/src/routes/accountProfiles.ts`, `mochi-cloud/migrations/0031_m39_profiles_sessions_groups.sql`, `mochi/src/api/profileSessions.ts`, `mochi/src/components/common/UserAvatar.tsx`, `mochi/src/components/profile/ProfileIdentityCard.tsx` |
| Avatar Frame Fallback | `AvatarFrame` keeps the initials in the DOM as the accessible name and fallback layer, and overlays the photo or snapshot absolutely; a failed image load reveals the initials instead of a broken frame | `mochi/src/components/common/AvatarFrame.tsx` |
| Account Session Tracking | One `account_sessions` row per live surface (`player` / `studio` / `mobile`), heartbeat on app bootstrap, device label derived from the user agent, masked IP hint, owner-only revoke, 180 s online window | `mochi-cloud/src/services/sessionDb.ts`, `mochi-cloud/src/routes/accountProfiles.ts`, `mochi/src/store/useAccountSessionsStore.ts`, `mochi/src/components/common/AccountSessionsStrip.tsx`, `mochi/src/components/settings/AccountSessionsCard.tsx`, `mochi/src/apps/shared/useAppBootstrap.ts` |
| Community Group Co-Creation | `GET /api/v1/social/groups/:id` returns the roster with roles, member games, and member drafts; owner promotes or demotes a developer, owner removes a member, owner or developer starts a shared group project that opens in Studio | `mochi-cloud/src/services/groupStudioDb.ts`, `mochi-cloud/src/routes/groupStudio.ts`, `mochi/src/api/groupStudio.ts`, `mochi/src/components/groups/GroupCommunityView.tsx`, `mochi/src/components/groups/GroupRosterPanels.tsx`, `mochi/src/components/studio/StudioHubCommunitySection.tsx` |
| Group-Aware Drafts & Games | `studio_project_drafts.group_id` and `games.group_id` link a world to its group; group draft reads and edits are role-gated, and the group id survives save and publish | `mochi-cloud/src/routes/drafts.ts`, `mochi-cloud/src/routes/games.ts`, `mochi-cloud/src/services/draftDb.ts`, `mochi-cloud/src/services/gameDb.ts`, `mochi/src/pages/studio/useStudioSavePublish.ts`, `mochi/src/pages/studio/useStudioVersioning.ts`, `mochi/src/components/studio/team/useStudioTeamBridge.ts` |
| Portal Surfaces | The groups page opens a community view per group, the navbar and Studio sidebar show live devices, and the account settings page manages the session list | `mochi/src/pages/GroupsPage.tsx`, `mochi/src/components/NavbarAccountPopover.tsx`, `mochi/src/components/studio/StudioHubSidebar.tsx`, `mochi/src/pages/SettingsPage.tsx` |
| Five-Locale Copy | Every new string lives in the smallest existing domain file (`playerMenuTypes`, `studioTeamTypes`, `pagesTypes`) and lands in `en`, `th`, `ja`, `zh`, and `id` in the same change | `mochi/src/i18n/playerMenuTypes.ts`, `mochi/src/i18n/studioTeamTypes.ts`, `mochi/src/i18n/locales/*PlayerMenu.ts`, `mochi/src/i18n/locales/*StudioTeam.ts` |

## Verification

- Verified by `mochi/tests/m39_profile_sessions_community.test.tsx`, `mochi/tests/m39_account_sessions_strip.test.tsx`, and `mochi-cloud/tests/m39_profiles_sessions_groups.test.ts`.
- `npm run typecheck`, `npm run verify:standards`, and `npm test` across both workspaces pass.
