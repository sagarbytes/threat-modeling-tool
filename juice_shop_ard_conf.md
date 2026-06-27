# System Architecture Reference Document (ARD)

## System Overview

The system is built using a modern **JavaScript, TypeScript** stack with **npm/Node.js, Express** frameworks.
It follows a decoupled client-server architecture consisting of a frontend interface, centralized backend service components, and multiple integrated datastores.

## 1. Core Components

### Frontend Applications

#### Frontend *(single-signal — verify)*
* **Technology Stack**: Frontend

### Backend Services

#### ftp
> ⚠️ **Low confidence — heuristically inferred. Manual review required.**
> Component boundary inferred from directory name only.
* **Technology Stack**: 

#### rsn
> ⚠️ **Low confidence — heuristically inferred. Manual review required.**
> Component boundary inferred from directory name only.
* **Technology Stack**: Node.js

#### uploads
> ⚠️ **Low confidence — heuristically inferred. Manual review required.**
> Component boundary inferred from directory name only.
* **Technology Stack**: 

#### models
> ⚠️ **Low confidence — heuristically inferred. Manual review required.**
> Component boundary inferred from directory name only.
* **Technology Stack**: Node.js

#### encryptionkeys
> ⚠️ **Low confidence — heuristically inferred. Manual review required.**
> Component boundary inferred from directory name only.
* **Technology Stack**: 

#### data
> ⚠️ **Low confidence — heuristically inferred. Manual review required.**
> Component boundary inferred from directory name only.
* **Technology Stack**: Node.js

#### routes *(single-signal — verify)*
* **Technology Stack**: Node.js
* **Exposed API Endpoints**:
  - `GET /` (Auth Required) *(single-signal — verify)* [File: `routes/dataErasure.ts:24`]
  - `POST /` (Auth Required) *(single-signal — verify)* [File: `routes/dataErasure.ts:74`]

#### juice-shop
* **Technology Stack**: Node.js
* **Architectural Capabilities**:
  - **Authentication**: Handles user registration, authentication (including 2FA status/setup/verification), and session management.
  - **File Upload**: Handles file upload logic and server-side profile image storage.
  - **External Integrations**: Incorporates outbound API clients targeting third-party endpoints.
* **Internal Modules (Implementation Details)**: `config, i18n, lib, monitoring, views`
* **Architecture Note**: Rate limiting detected but not applied globally — 6 route(s) protected out of 107 total endpoints discovered
* **Exposed API Endpoints**:
  - `POST /file-upload` (Auth Required) *(single-signal — verify)* [File: `server.ts:309`]
  - `POST /profile/image/file` (Auth Required) *(single-signal — verify)* [File: `server.ts:310`]
  - `POST /profile/image/url` (Auth Required) *(single-signal — verify)* [File: `server.ts:311`]
  - `POST /rest/memories` (Auth Required) *(single-signal — verify)* [File: `server.ts:312`]
  - `GET /api/Users` (Auth Required) *(single-signal — verify)* [File: `server.ts:362`]
  - `POST /api/Products` (Auth Required) *(single-signal — verify)* [File: `server.ts:368`]
  - `PUT /api/Products/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:369`]
  - `DELETE /api/Products/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:370`]
  - `POST /api/Challenges` (Auth Required) *(single-signal — verify)* [File: `server.ts:372`]
  - `POST /api/Hints` (Auth Required) *(single-signal — verify)* [File: `server.ts:375`]
  - `GET /api/Complaints` (Auth Required) *(single-signal — verify)* [File: `server.ts:380`]
  - `POST /api/Complaints` (Auth Required) *(single-signal — verify)* [File: `server.ts:381`]
  - `GET /api/Recycles` (Auth Required) *(single-signal — verify)* [File: `server.ts:384`]
  - `POST /api/Recycles` (Auth Required) *(single-signal — verify)* [File: `server.ts:385`]
  - `GET /api/Recycles/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:387`]
  - `PUT /api/Recycles/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:388`]
  - `DELETE /api/Recycles/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:389`]
  - `POST /api/SecurityQuestions` (Auth Required) *(single-signal — verify)* [File: `server.ts:391`]
  - `GET /api/SecurityAnswers` (Auth Required) *(single-signal — verify)* [File: `server.ts:394`]
  - `POST /api/Feedbacks` (Auth Required) *(single-signal — verify)* [File: `server.ts:401`]
  - `POST /api/Feedbacks` (Auth Required) *(single-signal — verify)* [File: `server.ts:403`]
  - `POST /api/Feedbacks` (Auth Required) *(single-signal — verify)* [File: `server.ts:405`]
  - `POST /api/Users` (Auth Required) *(single-signal — verify)* [File: `server.ts:407`]
  - `POST /api/Users` (Auth Required) *(single-signal — verify)* [File: `server.ts:419`]
  - `POST /api/Users` (Auth Required) *(single-signal — verify)* [File: `server.ts:420`]
  - `POST /api/Users` (Auth Required) *(single-signal — verify)* [File: `server.ts:421`]
  - `PUT /api/BasketItems/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:425`]
  - `POST /api/BasketItems` (Auth Required) *(single-signal — verify)* [File: `server.ts:426`]
  - `DELETE /api/Quantitys/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:428`]
  - `POST /api/Quantitys` (Auth Required) *(single-signal — verify)* [File: `server.ts:429`]
  - `PUT /api/Feedbacks/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:432`]
  - `POST /api/Cards` (Auth Required) *(single-signal — verify)* [File: `server.ts:437`]
  - `GET /api/Cards` (Auth Required) *(single-signal — verify)* [File: `server.ts:438`]
  - `PUT /api/Cards/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:439`]
  - `DELETE /api/Cards/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:440`]
  - `GET /api/Cards/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:441`]
  - `POST /api/PrivacyRequests` (Auth Required) *(single-signal — verify)* [File: `server.ts:443`]
  - `GET /api/PrivacyRequests` (Auth Required) *(single-signal — verify)* [File: `server.ts:444`]
  - `POST /api/Addresss` (Auth Required) *(single-signal — verify)* [File: `server.ts:447`]
  - `GET /api/Addresss` (Auth Required) *(single-signal — verify)* [File: `server.ts:448`]
  - `PUT /api/Addresss/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:449`]
  - `DELETE /api/Addresss/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:450`]
  - `GET /api/Addresss/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:451`]
  - `GET /api/Deliverys` (Auth Required) *(single-signal — verify)* [File: `server.ts:452`]
  - `GET /api/Deliverys/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:453`]
  - `POST /rest/2fa/verify` (Auth Required) *(single-signal — verify)* [File: `server.ts:457`]
  - `GET /rest/2fa/status` (Auth Required) *(single-signal — verify)* [File: `server.ts:462`]
  - `POST /rest/2fa/setup` (Auth Required) *(single-signal — verify)* [File: `server.ts:464`]
  - `POST /rest/2fa/disable` (Auth Required) *(single-signal — verify)* [File: `server.ts:470`]
  - `POST /rest/user/login` (Auth Required) *(single-signal — verify)* [File: `server.ts:595`]
  - `GET /rest/user/change-password` (Auth Required) *(single-signal — verify)* [File: `server.ts:596`]
  - `POST /rest/user/reset-password` (Auth Required) *(single-signal — verify)* [File: `server.ts:597`]
  - `GET /rest/user/security-question` (Auth Required) *(single-signal — verify)* [File: `server.ts:598`]
  - `GET /rest/user/whoami` (Auth Required) *(single-signal — verify)* [File: `server.ts:599`]
  - `GET /rest/user/authentication-details` (Auth Required) *(single-signal — verify)* [File: `server.ts:600`]
  - `GET /rest/products/search` (Auth Required) *(single-signal — verify)* [File: `server.ts:601`]
  - `GET /rest/basket/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:602`]
  - `POST /rest/basket/:id/checkout` (Auth Required) *(single-signal — verify)* [File: `server.ts:603`]
  - `PUT /rest/basket/:id/coupon/:coupon` (Auth Required) *(single-signal — verify)* [File: `server.ts:604`]
  - `GET /rest/admin/application-version` (Auth Required) *(single-signal — verify)* [File: `server.ts:605`]
  - `GET /rest/admin/application-configuration` (Auth Required) *(single-signal — verify)* [File: `server.ts:606`]
  - `GET /rest/repeat-notification` (Auth Required) *(single-signal — verify)* [File: `server.ts:607`]
  - `GET /rest/continue-code` (Auth Required) *(single-signal — verify)* [File: `server.ts:608`]
  - `GET /rest/continue-code-findIt` (Auth Required) *(single-signal — verify)* [File: `server.ts:609`]
  - `GET /rest/continue-code-fixIt` (Auth Required) *(single-signal — verify)* [File: `server.ts:610`]
  - `PUT /rest/continue-code-findIt/apply/:continueCode` (Auth Required) *(single-signal — verify)* [File: `server.ts:611`]
  - `PUT /rest/continue-code-fixIt/apply/:continueCode` (Auth Required) *(single-signal — verify)* [File: `server.ts:612`]
  - `PUT /rest/continue-code/apply/:continueCode` (Auth Required) *(single-signal — verify)* [File: `server.ts:613`]
  - `GET /rest/captcha` (Auth Required) *(single-signal — verify)* [File: `server.ts:614`]
  - `GET /rest/image-captcha` (Auth Required) *(single-signal — verify)* [File: `server.ts:615`]
  - `GET /rest/track-order/:id` (Auth Required) *(single-signal — verify)* [File: `server.ts:616`]
  - `GET /rest/country-mapping` (Auth Required) *(single-signal — verify)* [File: `server.ts:617`]
  - `GET /rest/saveLoginIp` (Auth Required) *(single-signal — verify)* [File: `server.ts:618`]
  - `POST /rest/user/data-export` (Auth Required) *(single-signal — verify)* [File: `server.ts:619`]
  - `POST /rest/user/data-export` (Auth Required) *(single-signal — verify)* [File: `server.ts:620`]
  - `GET /rest/languages` (Auth Required) *(single-signal — verify)* [File: `server.ts:621`]
  - `GET /rest/order-history` (Auth Required) *(single-signal — verify)* [File: `server.ts:622`]
  - `GET /rest/order-history/orders` (Auth Required) *(single-signal — verify)* [File: `server.ts:623`]
  - `PUT /rest/order-history/:id/delivery-status` (Auth Required) *(single-signal — verify)* [File: `server.ts:624`]
  - `GET /rest/wallet/balance` (Auth Required) *(single-signal — verify)* [File: `server.ts:625`]
  - `PUT /rest/wallet/balance` (Auth Required) *(single-signal — verify)* [File: `server.ts:626`]
  - `GET /rest/deluxe-membership` (Auth Required) *(single-signal — verify)* [File: `server.ts:627`]
  - `POST /rest/deluxe-membership` (Auth Required) *(single-signal — verify)* [File: `server.ts:628`]
  - `GET /rest/memories` (Auth Required) *(single-signal — verify)* [File: `server.ts:629`]
  - `GET /rest/products/:id/reviews` (Auth Required) *(single-signal — verify)* [File: `server.ts:631`]
  - `PUT /rest/products/:id/reviews` (Auth Required) *(single-signal — verify)* [File: `server.ts:632`]
  - `POST /rest/products/reviews` (Auth Required) *(single-signal — verify)* [File: `server.ts:634`]
  - `POST /rest/chat` (Auth Required) *(single-signal — verify)* [File: `server.ts:637`]
  - `POST /rest/web3/submitKey` (Auth Required) *(single-signal — verify)* [File: `server.ts:640`]
  - `GET /rest/web3/nftUnlocked` (Auth Required) *(single-signal — verify)* [File: `server.ts:641`]
  - `GET /rest/web3/nftMintListen` (Auth Required) *(single-signal — verify)* [File: `server.ts:642`]
  - `POST /rest/web3/walletNFTVerify` (Auth Required) *(single-signal — verify)* [File: `server.ts:643`]
  - `POST /rest/web3/walletExploitAddress` (Auth Required) *(single-signal — verify)* [File: `server.ts:644`]
  - `POST /b2b/v2/orders` (Auth Required) *(single-signal — verify)* [File: `server.ts:647`]
  - `GET /the/devs/are/so/funny/they/hid/an/easter/egg/within/the/easter/egg` (Auth Required) *(single-signal — verify)* [File: `server.ts:650`]
  - `GET /this/page/is/hidden/behind/an/incredibly/high/paywall/that/could/only/be/unlocked/by/sending/1btc/to/us` (Auth Required) *(single-signal — verify)* [File: `server.ts:651`]
  - `GET /we/may/also/instruct/you/to/refuse/all/reasonably/necessary/responsibility` (Auth Required) *(single-signal — verify)* [File: `server.ts:652`]
  - `GET /redirect` (Auth Required) *(single-signal — verify)* [File: `server.ts:658`]
  - `GET /promotion` (Auth Required) *(single-signal — verify)* [File: `server.ts:661`]
  - `GET /video` (Auth Required) *(single-signal — verify)* [File: `server.ts:662`]
  - `GET /profile` (Auth Required) *(single-signal — verify)* [File: `server.ts:665`]
  - `POST /profile` (Auth Required) *(single-signal — verify)* [File: `server.ts:666`]
  - `GET /snippets/:challenge` (Auth Required) *(single-signal — verify)* [File: `server.ts:669`]
  - `POST /snippets/verdict` (Auth Required) *(single-signal — verify)* [File: `server.ts:670`]
  - `GET /snippets/fixes/:key` (Auth Required) *(single-signal — verify)* [File: `server.ts:671`]
  - `POST /snippets/fixes` (Auth Required) *(single-signal — verify)* [File: `server.ts:672`]
  - `GET /metrics` (Auth Required) *(single-signal — verify)* [File: `server.ts:725`]

### Databases

#### BBolt Database *(single-signal — verify)*
* **Technology Stack**: BBolt Database

#### BadgerDB Database *(single-signal — verify)*
* **Technology Stack**: BadgerDB Database

#### Bolt Database *(single-signal — verify)*
* **Technology Stack**: Bolt Database

#### BuntDB Database *(single-signal — verify)*
* **Technology Stack**: BuntDB Database

#### GoLevelDB Database *(single-signal — verify)*
* **Technology Stack**: GoLevelDB Database

#### LevelDown Database *(single-signal — verify)*
* **Technology Stack**: LevelDown Database

#### LokiJS Database *(single-signal — verify)*
* **Technology Stack**: LokiJS Database

#### LowDB Database *(single-signal — verify)*
* **Technology Stack**: LowDB Database

#### MarsDB NoSQL Database *(single-signal — verify)*
* **Technology Stack**: MarsDB NoSQL Database

#### Memcached Store *(single-signal — verify)*
* **Technology Stack**: Memcached Store

#### MongoDB Database *(single-signal — verify)*
* **Technology Stack**: MongoDB Database

#### NeDB Embedded Database *(single-signal — verify)*
* **Technology Stack**: NeDB Embedded Database

#### NutsDB Database *(single-signal — verify)*
* **Technology Stack**: NutsDB Database

#### PickleDB Database *(single-signal — verify)*
* **Technology Stack**: PickleDB Database

#### PouchDB Database *(single-signal — verify)*
* **Technology Stack**: PouchDB Database

#### Redis Store *(single-signal — verify)*
* **Technology Stack**: Redis Store

#### RxDB Database *(single-signal — verify)*
* **Technology Stack**: RxDB Database

#### SQLite Database *(single-signal — verify)*
* **Technology Stack**: SQLite Database

#### TingoDB Database *(single-signal — verify)*
* **Technology Stack**: TingoDB Database

#### TinyDB Database *(single-signal — verify)*
* **Technology Stack**: TinyDB Database

#### ZODB Database *(single-signal — verify)*
* **Technology Stack**: ZODB Database

## 2. Trust Boundaries

### [High confidence] Boundary: External User Access Zone (Type: `network`)
* **Contained Components**: Frontend
* **Stance Policy**: `defaultToWorstCase = false` (Source: `none`)

### [High confidence] Boundary: Internal Service VPC Zone (Type: `network`)
* **Contained Components**: ftp, rsn, uploads, models, encryptionkeys, data, routes, juice-shop, BBolt Database, BadgerDB Database, Bolt Database, BuntDB Database, GoLevelDB Database, LevelDown Database, LokiJS Database, LowDB Database, MarsDB NoSQL Database, Memcached Store, MongoDB Database, NeDB Embedded Database, NutsDB Database, PickleDB Database, PouchDB Database, Redis Store, RxDB Database, SQLite Database, TingoDB Database, TinyDB Database, ZODB Database
* **Stance Policy**: `defaultToWorstCase = false` (Source: `none`)
* **Details**: Verified VPC boundary via IaC.

## 3. Data Flows

### High-Level Architecture Paths
- `Frontend` -> `juice-shop`
- `data` -> `MarsDB NoSQL Database`
- `data` -> `SQLite Database`
- `juice-shop` -> `MarsDB NoSQL Database`
- `juice-shop` -> `SQLite Database`
- `routes` -> `MarsDB NoSQL Database`
- `routes` -> `MongoDB Database`
- `routes` -> `SQLite Database`

### Linked Data Flow Details

| ID | Source | Target | Protocol | Flow Description | Confidence | File Link |
|---|---|---|---|---|---|---|
| `flow-1` | Frontend | juice-shop | `http` | Invokes POST /api/Challenges | Medium | `frontend/src/hacking-instructor/helpers/helpers.ts:19` |
| `flow-2` | Frontend | juice-shop | `http` | Invokes GET /rest/admin/application-configuration | Medium | `frontend/src/hacking-instructor/helpers/helpers.ts:42` |
| `flow-3` | data | MarsDB NoSQL Database | `in-process` | Queries model 'ChallengeModel' via Sequelize ORM | Low | `data/datacreator.ts:142` |
| `flow-4` | data | MarsDB NoSQL Database | `in-process` | Queries model 'ChallengeDependencyModel' via Sequelize ORM | Low | `data/datacreator.ts:162` |
| `flow-5` | data | MarsDB NoSQL Database | `in-process` | Queries model 'HintModel' via Sequelize ORM | Low | `data/datacreator.ts:178` |
| `flow-6` | data | MarsDB NoSQL Database | `in-process` | Queries model 'UserModel' via Sequelize ORM | Low | `data/datacreator.ts:192` |
| `flow-7` | data | MarsDB NoSQL Database | `in-process` | Queries model 'WalletModel' via Sequelize ORM | Low | `data/datacreator.ts:219` |
| `flow-8` | data | MarsDB NoSQL Database | `in-process` | Queries model 'DeliveryModel' via Sequelize ORM | Low | `data/datacreator.ts:235` |
| `flow-9` | data | MarsDB NoSQL Database | `in-process` | Queries model 'AddressModel' via Sequelize ORM | Low | `data/datacreator.ts:252` |
| `flow-10` | data | MarsDB NoSQL Database | `in-process` | Queries model 'CardModel' via Sequelize ORM | Low | `data/datacreator.ts:270` |
| `flow-11` | data | SQLite Database | `in-process` | Queries model 'UserModel' via Sequelize ORM | Low | `data/datacreator.ts:283` |
| `flow-12` | data | MarsDB NoSQL Database | `in-process` | Queries model 'ProductModel' via Sequelize ORM | Low | `data/datacreator.ts:289` |
| `flow-13` | data | MarsDB NoSQL Database | `in-process` | Queries model 'QuantityModel' via Sequelize ORM | Low | `data/datacreator.ts:320` |
| `flow-14` | data | MarsDB NoSQL Database | `in-process` | Queries model 'MemoryModel' via Sequelize ORM | Low | `data/datacreator.ts:333` |
| `flow-15` | data | SQLite Database | `in-process` | Queries model 'MemoryModel' via Sequelize ORM | Low | `data/datacreator.ts:365` |
| `flow-16` | data | SQLite Database | `in-process` | Queries model 'ProductModel' via Sequelize ORM | Low | `data/datacreator.ts:425` |
| `flow-17` | data | MarsDB NoSQL Database | `in-process` | Queries model 'BasketModel' via Sequelize ORM | Low | `data/datacreator.ts:489` |
| `flow-18` | data | MarsDB NoSQL Database | `in-process` | Queries model 'BasketItemModel' via Sequelize ORM | Low | `data/datacreator.ts:544` |
| `flow-19` | data | MarsDB NoSQL Database | `in-process` | Queries model 'FeedbackModel' via Sequelize ORM | Low | `data/datacreator.ts:578` |
| `flow-20` | data | MarsDB NoSQL Database | `in-process` | Queries model 'ComplaintModel' via Sequelize ORM | Low | `data/datacreator.ts:584` |
| `flow-21` | data | MarsDB NoSQL Database | `in-process` | Queries model 'RecycleModel' via Sequelize ORM | Low | `data/datacreator.ts:664` |
| `flow-22` | data | MarsDB NoSQL Database | `in-process` | Queries model 'SecurityQuestionModel' via Sequelize ORM | Low | `data/datacreator.ts:681` |
| `flow-23` | data | MarsDB NoSQL Database | `in-process` | Queries model 'SecurityAnswerModel' via Sequelize ORM | Low | `data/datacreator.ts:690` |
| `flow-24` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'WalletModel' via Sequelize ORM | Low | `routes/wallet.ts:12` |
| `flow-25` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'CardModel' via Sequelize ORM | Low | `routes/wallet.ts:24` |
| `flow-26` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'SecurityAnswerModel' via Sequelize ORM | Low | `routes/securityQuestion.ts:15` |
| `flow-27` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'SecurityQuestionModel' via Sequelize ORM | Low | `routes/securityQuestion.ts:22` |
| `flow-28` | routes | SQLite Database | `in-process` | Queries model 'CardModel' via Sequelize ORM | Low | `routes/payment.ts:21` |
| `flow-29` | routes | SQLite Database | `in-process` | Queries model 'SecurityAnswerModel' via Sequelize ORM | Low | `routes/dataErasure.ts:34` |
| `flow-30` | routes | SQLite Database | `in-process` | Queries model 'SecurityQuestionModel' via Sequelize ORM | Low | `routes/dataErasure.ts:43` |
| `flow-31` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'PrivacyRequestModel' via Sequelize ORM | Low | `routes/dataErasure.ts:83` |
| `flow-32` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'UserModel' via Sequelize ORM | Low | `routes/login.ts:75` |
| `flow-33` | routes | MarsDB NoSQL Database | `in-process` | Executes raw database query via SQLite client | Low | `routes/login.ts:34` |
| `flow-34` | routes | SQLite Database | `in-process` | Queries model 'UserModel' via Sequelize ORM | Low | `routes/resetPassword.ts:42` |
| `flow-35` | routes | SQLite Database | `in-process` | Executes raw database query via SQLite client | Low | `routes/search.ts:23` |
| `flow-36` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'BasketModel' via Sequelize ORM | Low | `routes/basket.ts:19` |
| `flow-37` | routes | MarsDB NoSQL Database | `in-process` | Queries collection 'reviewsCollection' via NoSQL client | Low | `routes/chat.ts:147` |
| `flow-38` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'ProductModel' via Sequelize ORM | Low | `routes/chat.ts:121` |
| `flow-39` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'CaptchaModel' via Sequelize ORM | Low | `routes/captcha.ts:37` |
| `flow-40` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'BasketItemModel' via Sequelize ORM | Low | `routes/basketItems.ts:68` |
| `flow-41` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'QuantityModel' via Sequelize ORM | Low | `routes/basketItems.ts:86` |
| `flow-42` | routes | MarsDB NoSQL Database | `in-process` | Queries collection 'ordersCollection' via NoSQL client | Low | `routes/trackOrder.ts:18` |
| `flow-43` | routes | SQLite Database | `in-process` | Queries model 'WalletModel' via Sequelize ORM | Low | `routes/deluxe.ts:25` |
| `flow-44` | routes | MongoDB Database | `in-process` | Queries collection 'ordersCollection' via NoSQL client | Low | `routes/order.ts:160` |
| `flow-45` | routes | SQLite Database | `in-process` | Queries model 'BasketModel' via Sequelize ORM | Low | `routes/order.ts:35` |
| `flow-46` | routes | SQLite Database | `in-process` | Queries model 'BasketItemModel' via Sequelize ORM | Low | `routes/order.ts:50` |
| `flow-47` | routes | SQLite Database | `in-process` | Queries model 'QuantityModel' via Sequelize ORM | Low | `routes/order.ts:74` |
| `flow-48` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'DeliveryModel' via Sequelize ORM | Low | `routes/order.ts:121` |
| `flow-49` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'ImageCaptchaModel' via Sequelize ORM | Low | `routes/imageCaptcha.ts:42` |
| `flow-50` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'MemoryModel' via Sequelize ORM | Low | `routes/memory.ts:17` |
| `flow-51` | routes | SQLite Database | `in-process` | Queries model 'MemoryModel' via Sequelize ORM | Low | `routes/memory.ts:24` |
| `flow-52` | routes | MongoDB Database | `in-process` | Queries collection 'reviewsCollection' via NoSQL client | Low | `routes/updateProductReviews.ts:17` |
| `flow-53` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'ChallengeModel' via Sequelize ORM | Low | `routes/metrics.ts:172` |
| `flow-54` | routes | SQLite Database | `in-process` | Queries model 'ChallengeModel' via Sequelize ORM | Low | `routes/metrics.ts:173` |
| `flow-55` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'FeedbackModel' via Sequelize ORM | Low | `routes/metrics.ts:181` |
| `flow-56` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'ComplaintModel' via Sequelize ORM | Low | `routes/metrics.ts:182` |
| `flow-57` | routes | SQLite Database | `in-process` | Queries model 'DeliveryModel' via Sequelize ORM | Low | `routes/delivery.ts:13` |
| `flow-58` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'AddressModel' via Sequelize ORM | Low | `routes/address.ts:11` |
| `flow-59` | routes | SQLite Database | `in-process` | Queries model 'AddressModel' via Sequelize ORM | Low | `routes/address.ts:18` |
| `flow-60` | routes | MarsDB NoSQL Database | `in-process` | Queries model 'RecycleModel' via Sequelize ORM | Low | `routes/recycles.ts:12` |
| `flow-61` | juice-shop | MarsDB NoSQL Database | `in-process` | Queries model 'WalletModel' via Sequelize ORM | Low | `server.ts:511` |
| `flow-62` | juice-shop | MarsDB NoSQL Database | `in-process` | Queries model 'HintModel' via Sequelize ORM | Low | `lib/challengeUtils.ts:35` |
| `flow-63` | juice-shop | SQLite Database | `in-process` | Queries model 'HintModel' via Sequelize ORM | Low | `lib/challengeUtils.ts:36` |
| `flow-64` | juice-shop | MarsDB NoSQL Database | `in-process` | Queries model 'ChallengeModel' via Sequelize ORM | Low | `lib/challengeUtils.ts:110` |
| `flow-65` | juice-shop | SQLite Database | `in-process` | Queries model 'ChallengeModel' via Sequelize ORM | Low | `lib/challengeUtils.ts:122` |

## 4. Security-Relevant Notes

* **juice-shop**: Rate limiting detected but not applied globally — 6 route(s) protected out of 107 total endpoints discovered

## 5. Promoted Findings

These source code snippets have been promoted by the combined heuristic engines for architectural security review:

### Component: Frontend

> [!WARNING]
> **Snippet from `frontend/src/app/welcome/welcome.component.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 24*
> ```typescript
>   private readonly configurationService = inject(ConfigurationService)
>   private readonly cookieService = inject(CookieService)
> 
>   private readonly welcomeBannerStatusCookieKey = 'welcomebanner_status'
> 
>   ngOnInit (): void {
>     const welcomeBannerStatus = this.cookieService.get(this.welcomeBannerStatusCookieKey)
> ```

> [!WARNING]
> **Snippet from `frontend/src/app/wallet-web3/wallet-web3.component.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 22*
> ```typescript
> import { MatButtonModule } from '@angular/material/button'
> import { MatCardModule } from '@angular/material/card'
> const { ethereum } = window
> const BankAddress = '0x413744D59d31AFDC2889aeE602636177805Bd7b0'
> // eslint-disable-next-line @typescript-eslint/no-unused-vars
> const client = createClient({
>   autoConnect: true,
> ```

> [!WARNING]
> **Snippet from `frontend/src/app/faucet/faucet.component.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 33*
> ```typescript
> })
> const { ethereum } = window
> 
> const nftAddress = '0x41427790c94E7a592B17ad694eD9c06A02bb9C39'
> const BeeTokenAddress = '0x36435796Ca9be2bf150CE0dECc2D8Fab5C4d6E13'
> const BeeFaucetAddress = '0x860e3616aD0E0dEDc23352891f3E10C4131EA5BC'
> ```

> [!WARNING]
> **Snippet from `frontend/src/app/faucet/faucet.component.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 34*
> ```typescript
> const { ethereum } = window
> 
> const nftAddress = '0x41427790c94E7a592B17ad694eD9c06A02bb9C39'
> const BeeTokenAddress = '0x36435796Ca9be2bf150CE0dECc2D8Fab5C4d6E13'
> const BeeFaucetAddress = '0x860e3616aD0E0dEDc23352891f3E10C4131EA5BC'
> 
> @Component({
> ```

> [!WARNING]
> **Snippet from `frontend/src/app/faucet/faucet.component.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 35*
> ```typescript
> 
> const nftAddress = '0x41427790c94E7a592B17ad694eD9c06A02bb9C39'
> const BeeTokenAddress = '0x36435796Ca9be2bf150CE0dECc2D8Fab5C4d6E13'
> const BeeFaucetAddress = '0x860e3616aD0E0dEDc23352891f3E10C4131EA5BC'
> 
> @Component({
>   selector: 'app-faucet',
> ```

> [!WARNING]
> **Snippet from `frontend/src/app/welcome-banner/welcome-banner.component.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 32*
> ```typescript
>   public showHackingInstructor = true
>   public showDismissBtn = true
> 
>   private readonly welcomeBannerStatusCookieKey = 'welcomebanner_status'
> 
>   ngOnInit (): void {
>     this.configurationService.getApplicationConfiguration().subscribe({
> ```

> [!WARNING]
> **Snippet from `frontend/src/assets/private/dat.gui.min.js` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 8*
> ```javascript
> dat.controllers.Controller=function(e){var a=function(a,d){this.initialValue=a[d];this.domElement=document.createElement("div");this.object=a;this.property=d;this.__onFinishChange=this.__onChange=void 0};e.extend(a.prototype,{onChange:function(a){this.__onChange=a;return this},onFinishChange:function(a){this.__onFinishChange=a;return this},setValue:function(a){this.object[this.property]=a;this.__onChange&&this.__onChange.call(this,a);this.updateDisplay();return this},getValue:function(){return this.object[this.property]},
>     updateDisplay:function(){return this},isModified:function(){return this.initialValue!==this.getValue()}});return a}(dat.utils.common);
> dat.dom.dom=function(e){function a(c){if("0"===c||e.isUndefined(c))return 0;c=c.match(d);return e.isNull(c)?0:parseFloat(c[1])}var b={};e.each({HTMLEvents:["change"],MouseEvents:["click","mousemove","mousedown","mouseup","mouseover"],KeyboardEvents:["keydown"]},function(c,a){e.each(c,function(c){b[c]=a})});var d=/(\d+(\.\d+)?)px/,f={makeSelectable:function(c,a){void 0!==c&&void 0!==c.style&&(c.onselectstart=a?function(){return!1}:function(){},c.style.MozUserSelect=a?"auto":"none",c.style.KhtmlUserSelect=
>     a?"auto":"none",c.unselectable=a?"on":"off")},makeFullscreen:function(c,a,d){e.isUndefined(a)&&(a=!0);e.isUndefined(d)&&(d=!0);c.style.position="absolute";a&&(c.style.left=0,c.style.right=0);d&&(c.style.top=0,c.style.bottom=0)},fakeEvent:function(c,a,d,f){d=d||{};var q=b[a];if(!q)throw Error("Event type "+a+" not supported.");var n=document.createEvent(q);switch(q){case "MouseEvents":n.initMouseEvent(a,d.bubbles||!1,d.cancelable||!0,window,d.clickCount||1,0,0,d.x||d.clientX||0,d.y||d.clientY||0,!1,
>     !1,!1,!1,0,null);break;case "KeyboardEvents":q=n.initKeyboardEvent||n.initKeyEvent;e.defaults(d,{cancelable:!0,ctrlKey:!1,altKey:!1,shiftKey:!1,metaKey:!1,keyCode:void 0,charCode:void 0});q(a,d.bubbles||!1,d.cancelable,window,d.ctrlKey,d.altKey,d.shiftKey,d.metaKey,d.keyCode,d.charCode);break;default:n.initEvent(a,d.bubbles||!1,d.cancelable||!0)}e.defaults(n,f);c.dispatchEvent(n)},bind:function(c,a,d,b){c.addEventListener?c.addEventListener(a,d,b||!1):c.attachEvent&&c.attachEvent("on"+a,d);return f},
>     unbind:function(c,a,d,b){c.removeEventListener?c.removeEventListener(a,d,b||!1):c.detachEvent&&c.detachEvent("on"+a,d);return f},addClass:function(a,d){if(void 0===a.className)a.className=d;else if(a.className!==d){var b=a.className.split(/ +/);-1==b.indexOf(d)&&(b.push(d),a.className=b.join(" ").replace(/^\s+/,"").replace(/\s+$/,""))}return f},removeClass:function(a,d){if(d){if(void 0!==a.className)if(a.className===d)a.removeAttribute("class");else{var b=a.className.split(/ +/),e=b.indexOf(d);-1!=
>         e&&(b.splice(e,1),a.className=b.join(" "))}}else a.className=void 0;return f},hasClass:function(a,d){return RegExp("(?:^|\\s+)"+d+"(?:\\s+|$)").test(a.className)||!1},getWidth:function(c){c=getComputedStyle(c);return a(c["border-left-width"])+a(c["border-right-width"])+a(c["padding-left"])+a(c["padding-right"])+a(c.width)},getHeight:function(c){c=getComputedStyle(c);return a(c["border-top-width"])+a(c["border-bottom-width"])+a(c["padding-top"])+a(c["padding-bottom"])+a(c.height)},getOffset:function(a){var d=
> ```

> [!WARNING]
> **Snippet from `frontend/src/assets/private/dat.gui.min.js` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 22*
> ```javascript
>     this.getValue();else{c=this.getValue();var b=Math.pow(10,this.__precision);c=Math.round(c*b)/b}a.value=c;return d.superclass.prototype.updateDisplay.call(this)}});return d}(dat.controllers.NumberController,dat.dom.dom,dat.utils.common);
> dat.controllers.NumberControllerSlider=function(e,a,b,d,f){function c(a,c,d,b,f){return b+(a-c)/(d-c)*(f-b)}var p=function(d,b,f,e,r){function y(d){d.preventDefault();var b=a.getOffset(h.__background),f=a.getWidth(h.__background);h.setValue(c(d.clientX,b.left,b.left+f,h.__min,h.__max));return!1}function g(){a.unbind(window,"mousemove",y);a.unbind(window,"mouseup",g);h.__onFinishChange&&h.__onFinishChange.call(h,h.getValue())}p.superclass.call(this,d,b,{min:f,max:e,step:r});var h=this;this.__background=
>     document.createElement("div");this.__foreground=document.createElement("div");a.bind(this.__background,"mousedown",function(c){a.bind(window,"mousemove",y);a.bind(window,"mouseup",g);y(c)});a.addClass(this.__background,"slider");a.addClass(this.__foreground,"slider-fg");this.updateDisplay();this.__background.appendChild(this.__foreground);this.domElement.appendChild(this.__background)};p.superclass=e;p.useDefaultStyles=function(){b.inject(f)};d.extend(p.prototype,e.prototype,{updateDisplay:function(){var a=
>     (this.getValue()-this.__min)/(this.__max-this.__min);this.__foreground.style.width=100*a+"%";return p.superclass.prototype.updateDisplay.call(this)}});return p}(dat.controllers.NumberController,dat.dom.dom,dat.utils.css,dat.utils.common,"/**\n * dat-gui JavaScript Controller Library\n * http://code.google.com/p/dat-gui\n *\n * Copyright 2011 Data Arts Team, Google Creative Lab\n *\n * Licensed under the Apache License, Version 2.0 (the \"License\");\n * you may not use this file except in compliance with the License.\n * You may obtain a copy of the License at\n *\n * http://www.apache.org/licenses/LICENSE-2.0\n */\n\n.slider {\n  box-shadow: inset 0 2px 4px rgba(0,0,0,0.15);\n  height: 1em;\n  border-radius: 1em;\n  background-color: #eee;\n  padding: 0 0.5em;\n  overflow: hidden;\n}\n\n.slider-fg {\n  padding: 1px 0 2px 0;\n  background-color: #aaa;\n  height: 1em;\n  margin-left: -0.5em;\n  padding-right: 0.5em;\n  border-radius: 1em 0 0 1em;\n}\n\n.slider-fg:after {\n  display: inline-block;\n  border-radius: 1em;\n  background-color: #fff;\n  border:  1px solid #aaa;\n  content: '';\n  float: right;\n  margin-right: -1em;\n  margin-top: -1px;\n  height: 0.9em;\n  width: 0.9em;\n}");
> dat.controllers.FunctionController=function(e,a,b){var d=function(b,c,e){d.superclass.call(this,b,c);var k=this;this.__button=document.createElement("div");this.__button.innerHTML=void 0===e?"Fire":e;a.bind(this.__button,"click",function(a){a.preventDefault();k.fire();return!1});a.addClass(this.__button,"button");this.domElement.appendChild(this.__button)};d.superclass=e;b.extend(d.prototype,e.prototype,{fire:function(){this.__onChange&&this.__onChange.call(this);this.__onFinishChange&&this.__onFinishChange.call(this,
>     this.getValue());this.getValue().call(this.object)}});return d}(dat.controllers.Controller,dat.dom.dom,dat.utils.common);
> dat.controllers.BooleanController=function(e,a,b){var d=function(b,c){d.superclass.call(this,b,c);var e=this;this.__prev=this.getValue();this.__checkbox=document.createElement("input");this.__checkbox.setAttribute("type","checkbox");a.bind(this.__checkbox,"change",function(){e.setValue(!e.__prev)},!1);this.domElement.appendChild(this.__checkbox);this.updateDisplay()};d.superclass=e;b.extend(d.prototype,e.prototype,{setValue:function(a){a=d.superclass.prototype.setValue.call(this,a);this.__onFinishChange&&
> ```

> [!WARNING]
> **Snippet from `frontend/src/assets/private/dat.gui.min.js` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 41*
> ```javascript
>                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 d){var b=a.getRoot(),c=b.__rememberedObjects.indexOf(d.object);if(-1!=c){var e=b.__rememberedObjectIndecesToControllers[c];void 0===e&&(e={},b.__rememberedObjectIndecesToControllers[c]=e);e[d.property]=d;if(b.load&&b.load.remembered){b=b.load.remembered;if(b[a.preset])b=b[a.preset];else if(b[z])b=b[z];else return;b[c]&&void 0!==b[c][d.property]&&(c=b[c][d.property],d.initialValue=c,d.setValue(c))}}}function K(a){var b=a.__save_row=document.createElement("li");g.addClass(a.domElement,"has-save");a.__ul.insertBefore(b,
>     a.__ul.firstChild);g.addClass(b,"save-row");var d=document.createElement("span");d.innerHTML="&nbsp;";g.addClass(d,"button gears");var c=document.createElement("span");c.innerHTML="Save";g.addClass(c,"button");g.addClass(c,"save");var e=document.createElement("span");e.innerHTML="New";g.addClass(e,"button");g.addClass(e,"save-as");var f=document.createElement("span");f.innerHTML="Revert";g.addClass(f,"button");g.addClass(f,"revert");var q=a.__preset_select=document.createElement("select");a.load&&
>     a.load.remembered?h.each(a.load.remembered,function(b,d){E(a,d,d==a.preset)}):E(a,z,!1);g.bind(q,"change",function(){for(var b=0;b<a.__preset_select.length;b++)a.__preset_select[b].innerHTML=a.__preset_select[b].value;a.preset=this.value});b.appendChild(q);b.appendChild(d);b.appendChild(c);b.appendChild(e);b.appendChild(f);if(w){var b=document.getElementById("dg-save-locally"),n=document.getElementById("dg-local-explain");b.style.display="block";b=document.getElementById("dg-local-storage");"true"===
>     localStorage.getItem(document.location.href+".isLocal")&&b.setAttribute("checked","checked");var k=function(){n.style.display=a.useLocalStorage?"block":"none"};k();g.bind(b,"change",function(){a.useLocalStorage=!a.useLocalStorage;k()})}var r=document.getElementById("dg-new-constructor");g.bind(r,"keydown",function(a){!a.metaKey||67!==a.which&&67!=a.keyCode||A.hide()});g.bind(d,"click",function(){r.innerHTML=JSON.stringify(a.getSaveObject(),void 0,2);A.show();r.focus();r.select()});g.bind(c,"click",
>     function(){a.save()});g.bind(e,"click",function(){var b=prompt("Enter a new preset name.");b&&a.saveAs(b)});g.bind(f,"click",function(){a.revert()})}function L(a){function b(f){f.preventDefault();e=f.clientX;g.addClass(a.__closeButton,m.CLASS_DRAG);g.bind(window,"mousemove",d);g.bind(window,"mouseup",c);return!1}function d(b){b.preventDefault();a.width+=e-b.clientX;a.onResize();e=b.clientX;return!1}function c(){g.removeClass(a.__closeButton,m.CLASS_DRAG);g.unbind(window,"mousemove",d);g.unbind(window,
>     "mouseup",c)}a.__resize_handle=document.createElement("div");h.extend(a.__resize_handle.style,{width:"6px",marginLeft:"-3px",height:"200px",cursor:"ew-resize",position:"absolute"});var e;g.bind(a.__resize_handle,"mousedown",b);g.bind(a.__closeButton,"mousedown",b);a.domElement.insertBefore(a.__resize_handle,a.domElement.firstElementChild)}function F(a,b){a.domElement.style.width=b+"px";a.__save_row&&a.autoPlace&&(a.__save_row.style.width=b+"px");a.__closeButton&&(a.__closeButton.style.width=b+"px")}
>     function B(a,b){var d={};h.each(a.__rememberedObjects,function(c,e){var f={};h.each(a.__rememberedObjectIndecesToControllers[e],function(a,d){f[d]=b?a.initialValue:a.getValue()});d[e]=f});return d}function E(a,b,d){var c=document.createElement("option");c.innerHTML=b;c.value=b;a.__preset_select.appendChild(c);d&&(a.__preset_select.selectedIndex=a.__preset_select.length-1)}function D(a,b){var d=a.__preset_select[a.__preset_select.selectedIndex];d.innerHTML=b?d.value+"*":d.value}function G(a){0!=a.length&&
> ```

> [!WARNING]
> **Snippet from `frontend/src/assets/private/dat.gui.min.js` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 49*
> ```javascript
>         g.addClass(this.domElement,"dg");this.__folders={};this.__controllers=[];this.__rememberedObjects=[];this.__rememberedObjectIndecesToControllers=[];this.__listening=[];a=a||{};a=h.defaults(a,{autoPlace:!0,width:m.DEFAULT_WIDTH});a=h.defaults(a,{resizable:a.autoPlace,hideable:a.autoPlace});h.isUndefined(a.load)?a.load={preset:z}:a.preset&&(a.load.preset=a.preset);h.isUndefined(a.parent)&&a.hideable&&I.push(this);a.resizable=h.isUndefined(a.parent)&&a.resizable;a.autoPlace&&h.isUndefined(a.scrollable)&&
>         (a.scrollable=!0);var e=w&&"true"===localStorage.getItem(document.location.href+".isLocal");Object.defineProperties(this,{parent:{get:function(){return a.parent}},scrollable:{get:function(){return a.scrollable}},autoPlace:{get:function(){return a.autoPlace}},preset:{get:function(){return c.parent?c.getRoot().preset:a.load.preset},set:function(b){c.parent?c.getRoot().preset=b:a.load.preset=b;for(b=0;b<this.__preset_select.length;b++)this.__preset_select[b].value==this.preset&&(this.__preset_select.selectedIndex=
>             b);c.revert()}},width:{get:function(){return a.width},set:function(b){a.width=b;F(c,b)}},name:{get:function(){return a.name},set:function(b){a.name=b;q&&(q.innerHTML=a.name)}},closed:{get:function(){return a.closed},set:function(b){a.closed=b;a.closed?g.addClass(c.__ul,m.CLASS_CLOSED):g.removeClass(c.__ul,m.CLASS_CLOSED);this.onResize();c.__closeButton&&(c.__closeButton.innerHTML=b?m.TEXT_OPEN:m.TEXT_CLOSED)}},load:{get:function(){return a.load}},useLocalStorage:{get:function(){return e},set:function(a){w&&
>         ((e=a)?g.bind(window,"unload",b):g.unbind(window,"unload",b),localStorage.setItem(document.location.href+".isLocal",a))}}});if(h.isUndefined(a.parent)){a.closed=!1;g.addClass(this.domElement,m.CLASS_MAIN);g.makeSelectable(this.domElement,!1);if(w&&e){c.useLocalStorage=!0;var f=localStorage.getItem(document.location.href+".gui");f&&(a.load=JSON.parse(f))}this.__closeButton=document.createElement("div");this.__closeButton.innerHTML=m.TEXT_CLOSED;g.addClass(this.__closeButton,m.CLASS_CLOSE_BUTTON);this.domElement.appendChild(this.__closeButton);
>             g.bind(this.__closeButton,"click",function(){c.closed=!c.closed})}else{void 0===a.closed&&(a.closed=!0);var q=document.createTextNode(a.name);g.addClass(q,"controller-name");f=u(c,q);g.addClass(this.__ul,m.CLASS_CLOSED);g.addClass(f,"title");g.bind(f,"click",function(a){a.preventDefault();c.closed=!c.closed;return!1});a.closed||(this.closed=!1)}a.autoPlace&&(h.isUndefined(a.parent)&&(H&&(x=document.createElement("div"),g.addClass(x,"dg"),g.addClass(x,m.CLASS_AUTO_PLACE_CONTAINER),document.body.appendChild(x),
>             H=!1),x.appendChild(this.domElement),g.addClass(this.domElement,m.CLASS_AUTO_PLACE)),this.parent||F(c,a.width));g.bind(window,"resize",function(){c.onResize()});g.bind(this.__ul,"webkitTransitionEnd",function(){c.onResize()});g.bind(this.__ul,"transitionend",function(){c.onResize()});g.bind(this.__ul,"oTransitionEnd",function(){c.onResize()});this.onResize();a.resizable&&L(this);c.getRoot();a.parent||d()};m.toggleHide=function(){C=!C;h.each(I,function(a){a.domElement.style.zIndex=C?-999:999;a.domElement.style.opacity=
>         C?0:1})};m.CLASS_AUTO_PLACE="a";m.CLASS_AUTO_PLACE_CONTAINER="ac";m.CLASS_MAIN="main";m.CLASS_CONTROLLER_ROW="cr";m.CLASS_TOO_TALL="taller-than-window";m.CLASS_CLOSED="closed";m.CLASS_CLOSE_BUTTON="close-button";m.CLASS_DRAG="drag";m.DEFAULT_WIDTH=245;m.TEXT_CLOSED="Close Controls";m.TEXT_OPEN="Open Controls";g.bind(window,"keydown",function(a){"text"===document.activeElement.type||72!==a.which&&72!=a.keyCode||m.toggleHide()},!1);h.extend(m.prototype,{add:function(a,b){return t(this,a,b,{factoryArgs:Array.prototype.slice.call(arguments,
> ```

### Component: rsn

> [!WARNING]
> **Snippet from `rsn/rsnOutput.ts` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 39*
> ```typescript
> 
> function printUpdateInstructions () {
>   console.log('After fixing the codefix files, run ' + colors.bold('npm run rsn') + ' again to verify.')
>   console.log('Only if diffs are intentional and codefixes are updated, lock the new state with ' + colors.bold('npm run rsn:update'))
> }
> 
> export {
> ```

### Component: data

> [!WARNING]
> **Snippet from `data/datacreator.ts` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 147*
> ```typescript
>       datacache.challenges[challenge.key] = challenge
>     }
>   } catch (err) {
>     logger.error(`Could not bulk insert Challenges: ${utils.getErrorMessage(err)}`)
>     return
>   }
> ```

> [!WARNING]
> **Snippet from `data/datacreator.ts` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 164*
> ```typescript
>     try {
>       await ChallengeDependencyModel.bulkCreate(allDependencyRecords)
>     } catch (err) {
>       logger.error(`Could not bulk insert ChallengeDependencies: ${utils.getErrorMessage(err)}`)
>     }
>   }
> ```

> [!WARNING]
> **Snippet from `data/datacreator.ts` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 180*
> ```typescript
>     try {
>       await HintModel.bulkCreate(allHintRecords)
>     } catch (err) {
>       logger.error(`Could not bulk insert Hints: ${utils.getErrorMessage(err)}`)
>     }
>   }
> }
> ```

> [!WARNING]
> **Snippet from `data/datacreator.ts` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 209*
> ```typescript
>         if (address != null) await createAddresses(user.id, address)
>         if (card != null) await createCards(user.id, card)
>       } catch (err) {
>         logger.error(`Could not insert User ${key}: ${utils.getErrorMessage(err)}`)
>       }
>     })
>   )
> ```

> [!WARNING]
> **Snippet from `data/datacreator.ts` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 243*
> ```typescript
>           icon
>         })
>       } catch (err) {
>         logger.error(`Could not insert Delivery Method: ${utils.getErrorMessage(err)}`)
>       }
>     })
>   )
> ```

*Note: 12 additional unsafe patterns in file data/datacreator.ts were detected but not included in full.*

### Component: routes

> [!WARNING]
> **Snippet from `routes/verify.ts` (Line Unknown)**
> Reason: *Potential Weak Cryptography: Weak hash function (MD5/SHA1) used in security-relevant context at line 267*
> ```typescript
>     { [Op.like]: '%z85%' },
>     { [Op.like]: '%base85%' },
>     { [Op.like]: '%hashids%' },
>     { [Op.like]: '%md5%' },
>     { [Op.like]: '%base64%' }
>   ]
> }
> ```

> [!WARNING]
> **Snippet from `routes/nftMint.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 9*
> ```typescript
> import { challenges } from '../data/datacache'
> import * as utils from '../lib/utils'
> 
> const nftAddress = '0x41427790c94E7a592B17ad694eD9c06A02bb9C39'
> const addressesMinted = new Set()
> let isEventListenerCreated = false
> ```

> [!WARNING]
> **Snippet from `routes/web3Wallet.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 9*
> ```typescript
> import * as challengeUtils from '../lib/challengeUtils'
> import { web3WalletABI } from '../data/static/contractABIs'
> 
> const web3WalletAddress = '0x413744D59d31AFDC2889aeE602636177805Bd7b0'
> const walletsConnected = new Set()
> let isEventListenerCreated = false
> ```

> [!WARNING]
> **Snippet from `routes/trackOrder.ts` (Line Unknown)**
> Reason: *Potential NoSQL Injection: Unsanitized input used with MongoDB operator at line 18*
> ```typescript
>     const id = !utils.isChallengeEnabled(challenges.reflectedXssChallenge) ? String(req.params.id).replace(/[^\w-]+/g, '') : utils.trunc(req.params.id, 60)
> 
>     challengeUtils.solveIf(challenges.reflectedXssChallenge, () => { return utils.contains(id, '<iframe src="javascript:alert(`xss`)">') })
>     db.ordersCollection.find({ $where: `this.orderId === '${id}'` }).then((order: any) => {
>       const result = utils.queryResultToJson(order)
>       challengeUtils.solveIf(challenges.noSqlOrdersChallenge, () => { return result.data.length > 1 })
>       if (result.data[0] === undefined) {
> ```

> [!WARNING]
> **Snippet from `routes/showProductReviews.ts` (Line Unknown)**
> Reason: *Potential NoSQL Injection: Unsanitized input used with MongoDB operator at line 36*
> ```typescript
>     // Measure how long the query takes, to check if there was a nosql dos attack
>     const t0 = new Date().getTime()
> 
>     db.reviewsCollection.find({ $where: 'this.product == ' + id }).then((reviews: Review[]) => {
>       const t1 = new Date().getTime()
>       challengeUtils.solveIf(challenges.noSqlCommandChallenge, () => { return (t1 - t0) > 2000 })
>       const user = security.authenticatedUsers.from(req)
> ```

> [!WARNING]
> **Snippet from `routes/metrics.ts` (Line Unknown)**
> Reason: *Potential SQL Injection: Dynamic concatenation in query construction at line 202*
> ```typescript
>         if (feedbackCount) interactionsMetrics.set({ type: 'feedback' }, feedbackCount)
>         if (complaintCount) interactionsMetrics.set({ type: 'complaint' }, complaintCount)
>       } catch (e: unknown) {
>         logger.warn('Error during metrics update loop: + ' + utils.getErrorMessage(e))
>       }
>     })()
>   }, 5000)
> ```

### Component: juice-shop

> [!WARNING]
> **Snippet from `Gruntfile.js` (Line Unknown)**
> Reason: *Potential Weak Cryptography: Weak hash function (MD5/SHA1) used in security-relevant context at line 76*
> ```javascript
>     const crypto = require('node:crypto')
>     fs.readdirSync('dist/').forEach(file => {
>       const buffer = fs.readFileSync('dist/' + file)
>       const md5 = crypto.createHash('md5')
>       md5.update(buffer)
>       const md5Hash = md5.digest('hex')
>       const md5FileName = 'dist/' + file + '.md5'
> ```

> [!WARNING]
> **Snippet from `Gruntfile.js` (Line Unknown)**
> Reason: *Potential Weak Cryptography: Weak hash function (MD5/SHA1) used in security-relevant context at line 77*
> ```javascript
>     fs.readdirSync('dist/').forEach(file => {
>       const buffer = fs.readFileSync('dist/' + file)
>       const md5 = crypto.createHash('md5')
>       md5.update(buffer)
>       const md5Hash = md5.digest('hex')
>       const md5FileName = 'dist/' + file + '.md5'
>       grunt.file.write(md5FileName, md5Hash)
> ```

> [!WARNING]
> **Snippet from `Gruntfile.js` (Line Unknown)**
> Reason: *Potential Weak Cryptography: Weak hash function (MD5/SHA1) used in security-relevant context at line 78*
> ```javascript
>       const buffer = fs.readFileSync('dist/' + file)
>       const md5 = crypto.createHash('md5')
>       md5.update(buffer)
>       const md5Hash = md5.digest('hex')
>       const md5FileName = 'dist/' + file + '.md5'
>       grunt.file.write(md5FileName, md5Hash)
>       grunt.log.write(`Checksum ${md5Hash} written to file ${md5FileName}.`).verbose.write('...').ok()
> ```

> [!WARNING]
> **Snippet from `Gruntfile.js` (Line Unknown)**
> Reason: *Potential Weak Cryptography: Weak hash function (MD5/SHA1) used in security-relevant context at line 79*
> ```javascript
>       const md5 = crypto.createHash('md5')
>       md5.update(buffer)
>       const md5Hash = md5.digest('hex')
>       const md5FileName = 'dist/' + file + '.md5'
>       grunt.file.write(md5FileName, md5Hash)
>       grunt.log.write(`Checksum ${md5Hash} written to file ${md5FileName}.`).verbose.write('...').ok()
>       grunt.log.writeln()
> ```

> [!WARNING]
> **Snippet from `lib/insecurity.ts` (Line Unknown)**
> Reason: *Potential Hardcoded Secret: Sensitive keyword assigned to literal string at line 23*
> ```typescript
> import * as z85 from 'z85'
> 
> export const publicKey = fs ? fs.readFileSync('encryptionkeys/jwt.pub', 'utf8') : 'placeholder-public-key'
> const privateKey = '-----BEGIN RSA PRIVATE KEY-----\r\nMIICXAIBAAKBgQDNwqLEe9wgTXCbC7+RPdDbBbeqjdbs4kOPOIGzqLpXvJXlxxW8iMz0EaM4BKUqYsIa+ndv3NAn2RxCd5ubVdJJcX43zO6Ko0TFEZx/65gY3BE0O6syCEmUP4qbSd6exou/F+WTISzbQ5FBVPVmhnYhG/kpwt/cIxK5iUn5hm+4tQIDAQABAoGBAI+8xiPoOrA+KMnG/T4jJsG6TsHQcDHvJi7o1IKC/hnIXha0atTX5AUkRRce95qSfvKFweXdJXSQ0JMGJyfuXgU6dI0TcseFRfewXAa/ssxAC+iUVR6KUMh1PE2wXLitfeI6JLvVtrBYswm2I7CtY0q8n5AGimHWVXJPLfGV7m0BAkEA+fqFt2LXbLtyg6wZyxMA/cnmt5Nt3U2dAu77MzFJvibANUNHE4HPLZxjGNXN+a6m0K6TD4kDdh5HfUYLWWRBYQJBANK3carmulBwqzcDBjsJ0YrIONBpCAsXxk8idXb8jL9aNIg15Wumm2enqqObahDHB5jnGOLmbasizvSVqypfM9UCQCQl8xIqy+YgURXzXCN+kwUgHinrutZms87Jyi+D8Br8NY0+Nlf+zHvXAomD2W5CsEK7C+8SLBr3k/TsnRWHJuECQHFE9RA2OP8WoaLPuGCyFXaxzICThSRZYluVnWkZtxsBhW2W8z1b8PvWUE7kMy7TnkzeJS2LSnaNHoyxi7IaPQUCQCwWU4U+v4lD7uYBw00Ga/xt+7+UqFPlPVdz1yyr4q24Zxaw0LgmuEvgU5dycq8N7JxjTubX0MIRR+G9fmDBBl8=\r\n-----END RSA PRIVATE KEY-----'
> 
> interface ResponseWithUser {
>   status?: string
> ```

> [!WARNING]
> **Snippet from `lib/insecurity.ts` (Line Unknown)**
> Reason: *Potential Weak Cryptography: Weak hash function (MD5/SHA1) used in security-relevant context at line 43*
> ```typescript
>   updateFrom: (req: Request, user: ResponseWithUser) => any
> }
> 
> export const hash = (data: string) => crypto.createHash('md5').update(data).digest('hex')
> export const hmac = (data: string) => crypto.createHmac('sha256', 'pa4qacea4VK9t9nGv7yZtwmj').update(data).digest('hex')
> 
> export const cutOffPoisonNullByte = (str: string) => {
> ```
