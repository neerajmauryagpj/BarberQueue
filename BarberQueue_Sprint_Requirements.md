# BarberQueue — Sprint-wise Requirements & UI Design Specification

**Version:** 1.0  
**Product type:** Multi-shop virtual queue management SaaS  
**Initial platform:** React Native + Expo  
**Backend:** Supabase Free Plan (pilot/MVP)  
**Database:** PostgreSQL  
**Realtime:** Supabase Realtime  
**Push notifications:** Expo Notifications  
**User modes:** Customer Mode and Shop Owner Mode only

---

## 1. Product Summary

BarberQueue helps customers join a barber shop's queue remotely, view the live queue and estimated waiting time, and receive reminders before their turn. Shop owners manage walk-ins and online tokens from one owner interface.

### Product promise

**Join the queue from your phone. Reach the shop when your turn is near.**

### MVP goals

1. Reduce unnecessary customer waiting inside the shop.
2. Give customers transparent queue position and estimated wait.
3. Let owners manage online and walk-in customers in one queue.
4. Automatically recalculate estimated times when queue conditions change.
5. Notify customers before their expected turn.
6. Support multiple shops using the same application.

### Explicit scope decision

The application has exactly two modes:
- **Customer Mode**
- **Shop Owner Mode**

There is no separate Barber/Staff mode or staff login in the MVP. Shop owners can manage barber profiles and assign work from Shop Owner Mode.

---

## 2. User Roles and Permissions

### 2.1 Customer

A customer can:
- Register and log in.
- Browse or search shops.
- Open a shop profile through search, link or QR code.
- View shop status, services, prices and queue summary.
- Join a shop queue and receive a token.
- View token status, people ahead and estimated waiting time.
- Receive push reminders and queue-change notifications.
- Cancel their own active token, subject to shop rules.
- View their own queue history.

A customer cannot:
- Change another customer's token.
- See other customers' phone numbers or private details.
- Change shop services, queue order or shop settings.

### 2.2 Shop Owner

A shop owner can:
- Register and create/manage a shop.
- Manage shop profile, hours and queue settings.
- Add, edit and deactivate services.
- Create and manage barber profiles within the owner mode.
- View all tokens belonging to their shop.
- Add walk-in customers.
- Start, complete, skip, recall and cancel tokens.
- Pause/resume/close the queue.
- Assign a token to a barber and manage barber availability.
- View basic daily and historical reports.

A shop owner can only access shops they own or are explicitly authorized to manage.

---

## 3. MVP Scope and Release Priorities

### P0 — Required for first pilot
- Authentication and role selection
- Shop registration and profile
- Shop discovery and QR entry
- Services and service durations
- Online queue joining
- Walk-in token creation
- Unique daily token numbering
- Combined online + walk-in queue
- Queue status management
- ETA calculation and recalculation
- Live queue updates
- Push notification registration and reminders
- Owner dashboard
- Basic security and RLS policies

### P1 — Include if sprint capacity allows
- Multiple barber assignment
- Queue history and basic reports
- Customer ratings/feedback
- Shop search filters
- Owner configurable reminder preferences

### Out of scope for MVP
- Online payments
- Separate staff application or login
- Multi-branch enterprise management
- Loyalty points and coupons
- WhatsApp/SMS notifications (can be a later paid integration)
- AI-based wait-time prediction
- Public customer-to-customer chat

---

# 4. Sprint-wise Development Requirements

Suggested sprint length: **1 week per sprint** for a small focused team. Adjust based on team size and testing capacity. Each sprint must finish with a testable build.

## Sprint 0 — Project Setup & Product Foundation

### Objective
Set up the React Native application, development workflow and Supabase project.

### Requirements
- Create Expo React Native project with TypeScript.
- Configure Expo Router.
- Configure environment variables for Supabase URL and anon/publishable key.
- Create Supabase development project.
- Set up Git repository and branch conventions.
- Configure ESLint, Prettier and TypeScript strict checks.
- Define design tokens: colors, spacing, typography, radius and shadows.
- Create reusable loading, empty, error and offline states.
- Configure app icon, splash screen and app display name.

### UI screens
- Splash screen
- Initial loading screen
- Welcome / mode selection screen
- Network error screen

### Acceptance criteria
- App runs on Android emulator and a physical Android device.
- Customer and Shop Owner entry points are visible.
- Supabase connection is verified without exposing service-role credentials.
- Build and lint checks pass.

### Deliverables
- Expo project
- Supabase project
- Base navigation
- Design system foundation
- README with local setup instructions

---

## Sprint 1 — Authentication & User Modes

### Objective
Allow customers and shop owners to securely register and sign in.

### Customer requirements
- Sign up / sign in using email OTP or another selected authentication method.
- Basic customer profile: name,email and phone number.
- Logout.
- Persist authenticated session.
- Customer lands in Customer Mode after login.

### Shop Owner requirements
- Owner registration and login.
- Owner profile.
- Shop setup onboarding after first login.
- Owner lands in Shop Owner Mode.
- Owner-only routes protected from customer access.

### Shared requirements
- Form validation.
- Loading and error handling.
- Session restoration on app restart.
- Terms and privacy consent links.
- Handle expired OTP and resend cooldown if email OTP is used.

### UI screens
- Welcome
- Choose Customer / Shop Owner
- Customer login
- Customer registration
- Owner login
- Owner registration
- OTP verification
- Profile completion

### Acceptance criteria
- A user can authenticate and remain signed in after restarting the app.
- Customer cannot access owner-only screens.
- Owner cannot manage a shop they do not own.
- Invalid inputs show understandable validation messages.

### Dependencies / decisions
- Confirm supported Supabase Auth method and SMS provider costs before enabling production OTP.
- Do not assume SMS OTP delivery is free.

---

## Sprint 2 — Shop Onboarding, Profile & Services

### Objective
Allow an owner to create a shop and configure the services offered.

### Shop owner requirements
- Create shop with name, address, location, contact number and description.
- Upload shop image/logo (optional for MVP).
- Configure opening and closing hours.
- Set shop open/closed status.
- Add, edit, activate and deactivate services.
- Each service has name, description, duration in minutes and price.
- Configure default queue settings.
- Generate a shareable shop link and QR code.

### Customer requirements
- View shop profile.
- View active services, prices and durations.
- View open/closed and queue accepting/paused status.

### UI screens
- Owner shop setup wizard
- Edit shop profile
- Business hours
- Service list
- Add/edit service
- Shop public profile
- Shop QR code

### Acceptance criteria
- Owner can create and update their shop.
- A shop must have at least one active service before accepting service-specific queue entries.
- Customers see only active/public shop details and active services.
- QR code opens the correct shop profile.

---

## Sprint 3 — Shop Discovery & Customer Queue Joining

### Objective
Let customers find a shop and join its queue remotely.

### Customer requirements
- Home screen with search.
- Search by shop name or locality.
- Open shop using QR code or share link.
- View queue status and estimated wait before joining.
- Select service.
- Enter or confirm customer name,email and phone.
- Confirm queue entry.
- Receive unique token number.
- View token confirmation.

### Queue rules
- A shop has one combined queue for online and walk-in customers in the MVP.
- Queue entries must be created through a trusted server-side operation or PostgreSQL RPC.
- Token number generation must be atomic and concurrency-safe.
- Prevent duplicate active tokens for the same customer at the same shop unless owner policy explicitly permits it.
- Do not expose customer email and phone numbers in public queue views.
- Queue joining is blocked if the shop is closed, queue is paused or capacity limit is reached.

### UI screens
- Customer home
- Search results
- Shop details
- Service selection
- Confirm queue entry
- Token generated
- Join queue unavailable state

### Acceptance criteria
- Two customers joining simultaneously receive different token numbers.
- A successful join creates exactly one queue token.
- A failed request does not leave a partial token.
- Customer sees token number, queue position and estimated wait.
- Customer receives a clear message if queue joining is unavailable.

---

## Sprint 4 — Owner Queue Management & Walk-ins

### Objective
Give the owner complete control over the shop's live queue.

### Owner requirements
- View waiting, called, serving, completed, skipped and cancelled tokens.
- Add walk-in customer with name, email, phone (optional if business rules permit), and service.
- Start service.
- Complete service.
- Skip customer.
- Recall skipped customer.
- Cancel token with reason (optional).
- Pause and resume queue.
- Close and reopen queue.
- Assign token to a barber profile.
- Mark barber available/unavailable.
- View queue count and current serving token.

### Queue status lifecycle
- `waiting`
- `called`
- `serving`
- `completed`
- `skipped`
- `cancelled`
- `no_show` (optional; define whether this is distinct from skipped)

### Business rules
- Only valid state transitions are allowed.
- A token cannot be completed before service starts.
- A completed or cancelled token cannot return to waiting.
- Skipped tokens must follow a defined recall policy.
- Owner actions must be recorded in queue event history.
- Walk-in and online tokens use the same queue ordering policy.
- Owner can reorder only if the shop policy allows it; every reorder must be audited.

### UI screens
- Owner dashboard
- Live queue list
- Add walk-in form
- Token details/action sheet
- Assign barber sheet
- Queue controls
- Barber management

### Acceptance criteria
- Owner actions update the database and all subscribed customer/owner screens.
- Invalid state transitions are rejected server-side.
- Walk-in tokens appear in the same queue as online tokens.
- Queue actions are recorded with actor and timestamp.

---

## Sprint 5 — ETA Engine & Realtime Queue Tracking

### Objective
Calculate realistic estimated waiting times and keep the app synchronized.

### ETA inputs
- Current serving token's remaining time.
- Service duration of customers ahead.
- Available barber count and barber assignment.
- Barber availability and breaks.
- Queue order and shop operating hours.
- Historical actual service durations (later enhancement; not required for first formula).

### Initial ETA approach
For a single active service lane:

`ETA = remaining_current_service + sum(service durations of tokens ahead)`

For multiple barbers, calculate each barber's workload and estimate the earliest feasible start time for the customer's assigned/eligible service lane. Do not simply divide the queue count by the number of barbers.

### Requirements
- Store estimated start time and estimated wait minutes.
- Recalculate ETA after join, cancel, skip, recall, start, completion, reassignment, pause/resume and barber availability changes.
- Update queue position in real time.
- Show ETA as an estimate, not a guaranteed appointment.
- Show last updated time.
- Handle unknown or unavailable ETA gracefully.

### Realtime requirements
- Subscribe only to the shop/queue data the signed-in user is authorized to see.
- Use Supabase Realtime for queue changes.
- Re-fetch authoritative state after reconnecting.
- Avoid relying on a client-only timer as the source of truth.

### UI screens
- Customer live token tracking
- Public queue summary
- Owner live queue
- ETA updated state
- Connection/reconnecting state

### Acceptance criteria
- Queue changes update connected screens without manual refresh.
- ETA recalculates after every relevant queue event.
- Reconnected clients receive current server state.
- Public views never expose private customer information.

---

## Sprint 6 — Push Notifications & Reminder Scheduler

### Objective
Notify customers before their expected turn.

### Notification types
- Token confirmed.
- Estimated wait updated significantly.
- 30-minute reminder.
- 15-minute reminder.
- You are next.
- Your turn has started / please check in.
- Token cancelled by shop (if applicable).

### Requirements
- Ask for notification permission at an appropriate moment, not immediately on first app launch.
- Register Expo push token and associate it with the authenticated user/device.
- Schedule reminders from trusted server-side logic.
- Recalculate/cancel/reschedule pending reminders whenever ETA changes.
- Prevent duplicate notifications using idempotency keys.
- Store notification status and delivery attempt metadata.
- Handle users who deny notification permission.
- Do not promise delivery at an exact second; push delivery depends on OS and network.

### Suggested implementation
- Use a scheduled server-side process or an external scheduler to find due reminders.
- Use Supabase Edge Functions to send push notifications through Expo Push API.
- Keep Expo access tokens and server secrets out of the mobile app.
- Store notification jobs and sent-event identifiers in the database.
- Start with one reminder preference (15 minutes) if implementation capacity is limited; add 30 minutes as a configurable option.

### UI screens
- Notification permission explanation
- Reminder preference settings
- In-app notification inbox (optional MVP)
- Notification disabled state

### Acceptance criteria
- A reminder is sent at most once per configured reminder threshold for a token/ETA version.
- If ETA moves later or earlier, obsolete reminders are invalidated.
- If the customer cancels, future reminders are cancelled.
- Notification failure is logged and retried where appropriate.

---

## Sprint 7 — History, Reports, Security & Pilot Release

### Objective
Harden the MVP and pilot with real barber shops.

### Customer requirements
- View previous tokens.
- View token outcome and shop details.
- Rejoin a shop queue from its profile (new token only).

### Owner requirements
- Daily total customers.
- Completed, cancelled and skipped counts.
- Average service duration (based on captured data).
- Basic date filter.
- Export is optional and can be deferred.

### Security and reliability
- Review every table's RLS policy.
- Test cross-shop data isolation.
- Test customer-to-customer data isolation.
- Test owner access to only owned shops.
- Validate all queue mutations server-side.
- Rate-limit sensitive endpoints where feasible.
- Add database indexes for shop, status, queue date and user queries.
- Configure error logging and crash reporting.
- Test poor network and reconnect scenarios.
- Document backup/export procedure because Free Plan backup guarantees are limited.

### Pilot plan
- Pilot with 3–5 shops.
- Observe real service durations.
- Compare estimated wait with actual service start.
- Track no-show and cancellation rates.
- Gather owner and customer feedback.
- Fix queue ordering and ETA issues before public launch.

### Acceptance criteria
- RLS test suite passes.
- No unauthorized cross-shop access is possible.
- Critical queue flows pass on physical Android devices.
- Pilot metrics can be reviewed by shop and date.
- Known limitations are documented.

---

# 5. UI Design System

## 5.1 Design direction

**Style:** Simple, friendly, modern, fast and easy for non-technical users.

The app should feel like a lightweight utility, not a complicated salon management ERP.

### Design principles
- Mobile-first layouts.
- Large readable text and touch targets.
- Primary action visible without scrolling.
- Minimal form fields.
- Clear queue status colors with text labels (never color alone).
- High contrast and accessible font sizes.
- Support smaller Android screens.
- Hindi and English localization should be considered in the component design.

## 5.2 Suggested visual tokens

| Token | Suggested value | Usage |
|---|---|---|
| Primary | `#2563EB` | Main actions |
| Success | `#16A34A` | Confirmed/completed |
| Warning | `#D97706` | Waiting/delay |
| Danger | `#DC2626` | Cancel/error |
| Background | `#F8FAFC` | App background |
| Surface | `#FFFFFF` | Cards |
| Text primary | `#0F172A` | Main text |
| Text secondary | `#64748B` | Supporting text |
| Border | `#E2E8F0` | Dividers and outlines |
| Radius | 12–16 px | Cards and inputs |

Use semantic design tokens in code so the palette can be changed consistently. Verify contrast before release.

## 5.3 Navigation

### Customer Mode
Bottom tabs:
1. Home
2. My Queue
3. History
4. Profile

### Shop Owner Mode
Bottom tabs:
1. Dashboard
2. Live Queue
3. Services
4. Settings

Barber profiles and assignments remain inside Shop Owner Mode.

---

# 6. Screen-by-Screen UI Requirements

## 6.1 Shared Welcome / Mode Selection

**Purpose:** Let the user choose the correct entry point.

Elements:
- BarberQueue logo and tagline.
- “I’m a Customer” primary card/button.
- “I own a Shop” secondary card/button.
- Login/register links.
- Terms and privacy links.

Behavior:
- If a signed-in user has a known mode, route to the relevant home screen.
- If the account has multiple permissions, show a mode switcher.
- Never trust a client-selected mode alone for authorization; enforce permissions in the backend.

## 6.2 Customer Home

**Header**
- Greeting.
- Location/locality selector (permission optional).
- Notification icon.

**Main content**
- Search shops input.
- Scan QR button.
- Nearby/recent shops section.
- Shop cards containing:
  - Shop name and locality.
  - Open/closed status.
  - Number of people waiting.
  - Approximate wait.
  - “View Shop” action.

**Empty state**
- “No shops found.”
- Search another locality or scan a shop QR code.

## 6.3 Shop Details

Elements:
- Shop cover image and name.
- Address and directions action.
- Open/closed and queue status.
- Waiting count and estimated wait.
- Service list with duration and price.
- “Join Queue” primary action.
- Shop hours and contact details.

Behavior:
- Disable Join Queue if closed or paused.
- Explain why joining is unavailable.
- Refresh live queue summary.

## 6.4 Service Selection & Join Queue

Elements:
- Select one service.
- Show duration and price.
- Customer name and phone confirmation (prefill profile).
- Estimated wait summary.
- Queue rules / late arrival note.
- Confirm Join Queue button.

Behavior:
- Prevent repeated taps from creating duplicate tokens.
- Show loading state while token is created.
- On success, navigate to token screen.
- On failure, show retry-safe error.

## 6.5 Customer Token / Live Queue

This is the most important customer screen.

**Top section**
- Status badge: Waiting / Your Turn / Serving / Completed.
- Large token number.
- Shop name.

**Queue progress**
- People ahead.
- Estimated waiting time.
- Estimated start time.
- Last updated time.
- Simple progress indicator.

**Actions**
- View shop directions.
- Cancel token (with confirmation and policy).
- Contact shop (if contact details are public).

**Notification note**
- “We’ll notify you when your turn is approaching.”
- If notifications are disabled, show instructions to enable them.

**Important UX**
- Clearly say “Estimated wait” and “Estimated start”; never present estimates as guaranteed.
- If queue changes, animate/update the ETA subtly and explain “Queue updated.”

## 6.6 Customer History

Elements:
- Date.
- Shop name.
- Service.
- Token number.
- Final status.
- Optional actual waiting time.

Filters:
- All
- Completed
- Cancelled

## 6.7 Owner Dashboard

**Header**
- Shop name.
- Open/closed status toggle.
- Profile/settings shortcut.

**KPI cards**
- Waiting now.
- Currently serving.
- Completed today.
- Total customers today.

**Primary actions**
- Open Live Queue.
- Add Walk-in.
- Pause/Resume Queue.

**Secondary content**
- Current serving token.
- Next few tokens.
- Queue health / delay alert.
- Today's simple summary.

Avoid showing revenue KPIs in MVP unless payments and reliable fee recording are implemented.

## 6.8 Owner Live Queue

Queue groups:
- Currently Serving
- Waiting
- Skipped (collapsed section)
- Completed (optional collapsed section)

Each token card:
- Token number.
- Customer display name.
- Service.
- Join time.
- Estimated start.
- Assigned barber (if enabled).

Actions:
- Start
- Complete
- Skip
- Recall
- Cancel
- Assign barber

Use confirmation dialogs for destructive or irreversible actions.

## 6.9 Add Walk-in

Fields:
- Customer name (required or configurable).
- Phone number (optional, with consent if used for notifications).
- Service.
- Barber assignment (optional).
- Add to queue button.

Success:
- Show generated token.
- Offer “Copy token” or “Add another walk-in.”

## 6.10 Services Management

List:
- Service name.
- Duration.
- Price.
- Active/inactive status.

Actions:
- Add service.
- Edit service.
- Activate/deactivate.

Form validation:
- Name required.
- Duration must be a positive integer.
- Price must be zero or greater.
- Prevent deactivation if business rules require existing tokens to remain valid; historical tokens must retain a snapshot of the selected service details.

## 6.11 Shop Settings

Sections:
- Shop profile.
- Business hours.
- Queue settings.
- Reminder settings.
- Barber profiles.
- QR code and share link.
- Account and logout.

---

# 7. Suggested Database Schema

Use PostgreSQL with UUID primary keys and timestamps. Final schema should be reviewed before migrations are applied.

## Core tables

### profiles
- `id` UUID, references `auth.users`
- `full_name`
- `phone`
- `email`
- `created_at`
- `updated_at`

### shops
- `id`
- `owner_id`
- `name`
- `description`
- `address`
- `locality`
- `latitude`
- `longitude`
- `phone`
- `email`
- `logo_path`
- `opening_hours` JSONB
- `is_open`
- `queue_status` (`active`, `paused`, `closed`)
- `created_at`
- `updated_at`

### shop_services
- `id`
- `shop_id`
- `name`
- `description`
- `duration_minutes`
- `price`
- `is_active`
- `created_at`
- `updated_at`

### barbers
- `id`
- `shop_id`
- `display_name`
- `is_available`
- `created_at`
- `updated_at`

Note: Barber records are managed only by the Shop Owner. They do not have login accounts in the MVP.

### queue_sessions
- `id`
- `shop_id`
- `queue_date`
- `last_token_number`
- `created_at`
- Unique constraint on (`shop_id`, `queue_date`)

### queue_tokens
- `id`
- `shop_id`
- `queue_session_id`
- `customer_id` nullable for guest/walk-in policy
- `barber_id` nullable
- `service_id`
- `token_number`
- `customer_name`
- `customer_phone` nullable
- `source` (`online`, `walk_in`)
- `status`
- `estimated_wait_minutes`
- `estimated_start_at`
- `joined_at`
- `called_at`
- `started_at`
- `completed_at`
- `cancelled_at`
- `created_at`
- `updated_at`

### queue_events
- `id`
- `shop_id`
- `token_id`
- `actor_user_id`
- `event_type`
- `old_status`
- `new_status`
- `metadata` JSONB
- `created_at`

### device_push_tokens
- `id`
- `user_id`
- `expo_push_token`
- `platform`
- `is_active`
- `created_at`
- `updated_at`

### notification_jobs
- `id`
- `token_id`
- `user_id`
- `notification_type`
- `eta_version`
- `scheduled_for`
- `status`
- `sent_at`
- `attempt_count`
- `idempotency_key`
- `created_at`

### customer_reviews (optional P1)
- `id`
- `shop_id`
- `token_id`
- `customer_id`
- `rating`
- `comment`
- `created_at`

## Database rules
- Add indexes on `shop_id`, `status`, `queue_session_id`, `customer_id` and relevant time columns.
- Add a unique constraint for token number within a queue session.
- Use a transaction/RPC for token allocation.
- Keep service name, duration and price snapshots on a token so later service edits do not rewrite history.
- Use RLS on every client-accessible table.
- Do not expose private customer phone numbers in public queue data.
- Use server-side functions for privileged queue state changes.
- Never put the Supabase service-role key in the app.

---

# 8. Suggested Backend Operations / RPCs

The mobile app should call controlled operations rather than directly changing queue state.

Suggested operations:
- `create_shop`
- `update_shop_profile`
- `create_shop_service`
- `update_shop_service`
- `join_queue`
- `add_walk_in`
- `cancel_customer_token`
- `start_service`
- `complete_service`
- `skip_token`
- `recall_token`
- `assign_barber`
- `update_barber_availability`
- `pause_queue`
- `resume_queue`
- `close_queue`
- `recalculate_queue_eta`
- `register_push_token`

Every mutation must validate the authenticated user, shop ownership, allowed state transition and relevant business rules.

---

# 9. Key Non-Functional Requirements

- Android-first responsive mobile experience.
- Support intermittent/slow mobile internet.
- Reconnect and fetch authoritative queue state.
- Protect personal data with RLS.
- Atomic token creation.
- Idempotent queue actions and notification jobs.
- Clear loading, empty, offline and error states.
- Accessible text contrast and touch targets.
- Basic crash/error monitoring.
- Avoid expensive realtime subscriptions and excessive database polling.

---

# 10. Testing Checklist

## Customer
- Register/login/logout.
- Search and open shop.
- QR code opens correct shop.
- View services.
- Join queue.
- Duplicate join prevention.
- View live token and ETA.
- Cancel token.
- Receive push notification.
- Reconnect after network loss.
- Cannot view another customer's private details.

## Shop Owner
- Create and edit shop.
- Manage services.
- Add walk-in.
- View combined queue.
- Start and complete service.
- Skip and recall.
- Pause/resume/close queue.
- Assign barber.
- View daily counts.
- Cannot access another shop's data.

## System
- Concurrent token generation.
- Token number uniqueness.
- Invalid state transition rejection.
- ETA recalculation after every relevant event.
- Notification duplicate prevention.
- RLS and cross-shop access tests.
- Realtime reconnect behavior.
- Time zone and daily queue reset behavior.

---

# 11. Supabase Free Plan — Pilot Considerations

The Free Plan is suitable for early development and a small pilot, but it has resource limits and is not a production uptime guarantee.

Before launch:
- Verify current Supabase quotas and terms.
- Account for project pausing after inactivity on the Free Plan.
- Plan database backups/exports.
- Monitor database size, egress, realtime usage and function invocations.
- Avoid storing unnecessary images or logs.
- Keep notification scheduling lightweight.
- Have a paid-plan upgrade path before onboarding many shops.

Push notifications also depend on Expo, Android/iOS permissions and network delivery; they are not guaranteed to arrive at an exact time.

---

# 12. Definition of MVP Done

The MVP is ready for pilot when:

1. A customer can discover a shop and join its queue.
2. An owner can add walk-in customers to the same queue.
3. Every token has a unique number.
4. Owner can start, complete, skip and cancel tokens.
5. Customer can see live queue position and estimated wait.
6. ETA changes when queue state changes.
7. Customer can receive configured push reminders.
8. Customer and owner data are isolated securely.
9. The complete core flow works on physical Android devices.
10. At least 3–5 pilot shops can use the system and provide feedback.

---

## 13. Recommended Build Order

1. Sprint 0: Foundation
2. Sprint 1: Authentication and two user modes
3. Sprint 2: Shop and services
4. Sprint 3: Customer discovery and online queue
5. Sprint 4: Owner queue and walk-ins
6. Sprint 5: ETA and realtime
7. Sprint 6: Push notifications
8. Sprint 7: History, security and pilot

**Critical path:** Do not start with complex analytics or payments. First make the combined online + walk-in queue reliable. Accurate queue state and ETA are the core value of BarberQueue.
