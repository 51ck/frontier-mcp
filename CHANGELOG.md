# Changelog

Package release notes for `frontier-mcp` (npm). Not part of the `.scratch/` issue tracker.

## [4.5.0](https://github.com/51ck/frontier-mcp/compare/v4.4.0...v4.5.0) (2027-01-01)

### Features

* **tools:** tell an agent to send a write and its commit in one message ([#97](https://github.com/51ck/frontier-mcp/issues/97)) ([146a6f4](https://github.com/51ck/frontier-mcp/commit/146a6f49d89c4a54a16db9a76a333516983513d6))
* **update_ticket:** correct a Ticket's text in place with edit_text ([#96](https://github.com/51ck/frontier-mcp/issues/96)) ([8102e94](https://github.com/51ck/frontier-mcp/commit/8102e945f223318dfe6197156646fdc5d1954180))

## [4.4.0](https://github.com/51ck/frontier-mcp/compare/v4.3.0...v4.4.0) (2026-12-31)

### Features

* **server:** long sessions cost fewer tokens, and lists show only the blockers that still hold ([#93](https://github.com/51ck/frontier-mcp/issues/93)) ([11acb4a](https://github.com/51ck/frontier-mcp/commit/11acb4a0f96288b7f7d435dc79d173579e73c2dd))

### Bug Fixes

* **update_ticket:** a reopen keeps the old answer in the comment log ([#92](https://github.com/51ck/frontier-mcp/issues/92)) ([ca766b3](https://github.com/51ck/frontier-mcp/commit/ca766b30b5361a2a47395c0b9bb5bd78a9ecd0a9))

## [4.3.0](https://github.com/51ck/frontier-mcp/compare/v4.2.0...v4.3.0) (2026-12-31)

### Features

* **instructions:** an Opus session loads two schemas, and closes and commits in one message ([#86](https://github.com/51ck/frontier-mcp/issues/86)) ([044cc15](https://github.com/51ck/frontier-mcp/commit/044cc15fc3a3e776d4c7e0df97cc0eafab00e146))
* **setup:** the doctor reads a project's Codex config ([#88](https://github.com/51ck/frontier-mcp/issues/88)) ([95c7f61](https://github.com/51ck/frontier-mcp/commit/95c7f6158a432139eea9be734e4b71bba29dcf3e))
* **update_ticket:** a resolve that replaces a stored answer says so ([#83](https://github.com/51ck/frontier-mcp/issues/83)) ([e86a95b](https://github.com/51ck/frontier-mcp/commit/e86a95b45c4378f52bafd08332990922b7bdc91c))

### Bug Fixes

* **map:** a GENERATED marker in a Ticket's text no longer corrupts the Map ([#89](https://github.com/51ck/frontier-mcp/issues/89)) ([05a486a](https://github.com/51ck/frontier-mcp/commit/05a486a2840d462db0c85c262db6315b18b9d5ee))

## [4.2.0](https://github.com/51ck/frontier-mcp/compare/v4.1.0...v4.2.0) (2026-12-30)

### Features

* **server:** starting work takes two requests instead of four ([#77](https://github.com/51ck/frontier-mcp/issues/77)) ([3b073ec](https://github.com/51ck/frontier-mcp/commit/3b073ec0b2d54135f403c7270024afb692788065))
* **server:** tell an agent when to use the server, and say which files it does not read ([#72](https://github.com/51ck/frontier-mcp/issues/72)) ([471cd84](https://github.com/51ck/frontier-mcp/commit/471cd8424e853f00f506263361381647ffbb3ea7))
* **server:** work asked for in plain words finds its Ticket ([#75](https://github.com/51ck/frontier-mcp/issues/75)) ([a15e3bf](https://github.com/51ck/frontier-mcp/commit/a15e3bf9110d4ba23d8151e4d8188855e1139e6a))
* **tracker-doc:** the document a session opens is 3 KB, not 34 ([#78](https://github.com/51ck/frontier-mcp/issues/78)) ([6033782](https://github.com/51ck/frontier-mcp/commit/6033782eaf31a6751ceecb157dc7834b0de7a47d))
* **update_ticket:** a claim says when it was already held and what blocks the Ticket ([#64](https://github.com/51ck/frontier-mcp/issues/64)) ([8eaac9b](https://github.com/51ck/frontier-mcp/commit/8eaac9b7e6d6fee72a4bad56de9ba727dbbf52c5))

### Bug Fixes

* **body:** a value written to a CRLF Ticket takes the file's line endings ([#66](https://github.com/51ck/frontier-mcp/issues/66)) ([8dde643](https://github.com/51ck/frontier-mcp/commit/8dde6431be3d189b6901fbb9b1ee2acb8ba0d0ce))
* **body:** keep the indentation of a body's, answer's and shown body's first line ([#63](https://github.com/51ck/frontier-mcp/issues/63)) ([bdfc8cc](https://github.com/51ck/frontier-mcp/commit/bdfc8cc9a261ed20002b0710adb6958a3682d9bd))
* **claim:** a Ticket released by hand can be claimed, and an agent that stops says where its work is ([#81](https://github.com/51ck/frontier-mcp/issues/81)) ([911e942](https://github.com/51ck/frontier-mcp/commit/911e9422967ce7e69ed97d3e46b6ae316004ac24))
* **tools:** stored text with a line break cannot forge a line in a result ([#67](https://github.com/51ck/frontier-mcp/issues/67)) ([2928536](https://github.com/51ck/frontier-mcp/commit/2928536494ebc588f74522a7598a408f7005bf4e))
* **update_ticket:** a tick that matches nothing lists the Ticket's criteria ([#61](https://github.com/51ck/frontier-mcp/issues/61)) ([f89810e](https://github.com/51ck/frontier-mcp/commit/f89810e4de2af1176fe7866709495e319e56601d)), closes [#42](https://github.com/51ck/frontier-mcp/issues/42)
* **watcher:** a re-sync that attaches a watch settles like the first attach ([#65](https://github.com/51ck/frontier-mcp/issues/65)) ([2d1f311](https://github.com/51ck/frontier-mcp/commit/2d1f311e712cfd460dfb9f71c66fa83c87f56dcc))

## [4.1.0](https://github.com/51ck/frontier-mcp/compare/v4.0.0...v4.1.0) (2026-12-09)

### Features

* **update_ticket:** add or remove one Edge without replacing blocked_by ([#59](https://github.com/51ck/frontier-mcp/issues/59)) ([562d150](https://github.com/51ck/frontier-mcp/commit/562d1506cbcf3f18867185c3b095aa3f3f7834bd)), closes [#58](https://github.com/51ck/frontier-mcp/issues/58)

## [4.0.0](https://github.com/51ck/frontier-mcp/compare/v3.0.0...v4.0.0) (2026-11-24)

### ⚠ BREAKING CHANGES

* **tools:** a call carrying a key a tool does not define, at the top
  level or inside a nested object, now fails instead of being ignored.

### Features

* **get_tickets:** sections returns only the named body sections ([08fb9cb](https://github.com/51ck/frontier-mcp/commit/08fb9cb82f22979535d90b67917920636edce9f1))
* **list_efforts:** the root line names the server version ([222a316](https://github.com/51ck/frontier-mcp/commit/222a3167599a839ddb1d5b4ac4aad99707f2cd26))
* **tickets:** a Ticket read shows what it blocks, a resolve what it freed ([19e030f](https://github.com/51ck/frontier-mcp/commit/19e030f2e17565abad3f38cb822d9459b565d229))
* **tools:** a tool refuses an argument it does not define ([e525dba](https://github.com/51ck/frontier-mcp/commit/e525dba14f301afe40626477b520903b3b5ef531))
* **update_ticket:** add_criteria appends unticked acceptance criteria ([6e328f8](https://github.com/51ck/frontier-mcp/commit/6e328f8e561a84a020abb4e2b7ad66f1e680d782))

### Bug Fixes

* **driver:** a scan raced by an invalidation keeps its Board warnings ([ffeb004](https://github.com/51ck/frontier-mcp/commit/ffeb004ed0da4a5a03e14df9794c4956c5e52f20))
* **registry:** one directory gets one driver, however its root is spelled ([60620c8](https://github.com/51ck/frontier-mcp/commit/60620c8190ef3a052f83ca9431fa1e415c01c085))
* **setup:** Claude Code preview and doctor see every scope that wins ([53ac0e5](https://github.com/51ck/frontier-mcp/commit/53ac0e574ce0b55265e6bc47135036d4be85ee23))
* **watcher:** on Linux, a directory replaced in place is watched again ([7108254](https://github.com/51ck/frontier-mcp/commit/710825434cf270f581f9ee43bd500cfc142e80af))

## [3.0.0](https://github.com/51ck/frontier-mcp/compare/v2.0.0...v3.0.0) (2026-11-19)

### ⚠ BREAKING CHANGES

* **ticket:** existing Tickets stop being Tickets until
  `frontier: ticket` is added to each by hand or by an agent.
* **tools:** migrate_effort is removed.

### Features

* **ticket:** a file is a Ticket only when it carries frontier: ticket ([96bdd41](https://github.com/51ck/frontier-mcp/commit/96bdd41cf8d207b7bd44d0ef601755f36c9ba30e))
* **ticket:** a Ticket can carry tags ([2c2994a](https://github.com/51ck/frontier-mcp/commit/2c2994a375d0ad5653254e0196e3c7d9e8a37957))
* **ticket:** extra metadata, and writes that edit the fence as text ([9723e69](https://github.com/51ck/frontier-mcp/commit/9723e6945b4bceb5b643f25de64f2431fbc42f80))
* **tools:** check_tracker replaces migrate_effort ([72a179a](https://github.com/51ck/frontier-mcp/commit/72a179a8060fd0ae868eb85405511cb421db82e9))

### Bug Fixes

* **scripts:** runtime and setup checks know check_tracker ([bc5b6ee](https://github.com/51ck/frontier-mcp/commit/bc5b6ee3c082450d891699362100970dd76d2ce3))

## [2.0.0](https://github.com/51ck/frontier-mcp/compare/v1.0.1...v2.0.0) (2026-11-18)

### ⚠ BREAKING CHANGES

* **migrate:** `id_pattern` in `frontier.yml` is ignored; a workspace
  that still sets it gets one Board warning and no write is refused
  because of that file. `migrate_effort` no longer adds an `id`.
* **create:** `key` is replaced by `name`, which is required. New
  Tickets carry no minted id. Creation needs a filesystem with hard links.
* **foreign:** the "foreign fence" Board warning and the whole-fence
  presentation for an id-less Ticket are gone. An id-carrying Ticket that
  holds Unimported keys is now counted on its Board.
* **names:** the `<effort>#<order>` handle is no longer produced or
  accepted, and the Board's `no id (N)` warning is gone. Workspaces whose
  Tickets all carry ids are byte-identical.

### Features

* **board:** order a Board by its Edges (Tk2s74f) ([f43415a](https://github.com/51ck/frontier-mcp/commit/f43415a47bbddbce0b0ff454e168fa9503a3cc3b))
* **create:** create_tickets takes a name and mints nothing (Tz2cgzr) ([9502a83](https://github.com/51ck/frontier-mcp/commit/9502a832701dd1aa1aafecce396e65dc0c97e0ce))
* **edges:** refuse a near-miss Edge, store the rest in shortest form (Tyughqp) ([bbb9334](https://github.com/51ck/frontier-mcp/commit/bbb933446e9bbf21df807d735c22417d4afe0627))
* **foreign:** Foreign means no parseable fence (To7zwid) ([163e847](https://github.com/51ck/frontier-mcp/commit/163e847504931e15ef4e3ca7dc744cbff5df32a8))
* **migrate:** stop minting and remove the id pattern (Tjgohfq, Td5xifi) ([68d7a64](https://github.com/51ck/frontier-mcp/commit/68d7a6460a087dc9a0bb07d0cc59de61ffbd9627))
* **names:** read, show and address a Ticket by its name (T7idjze) ([b408c59](https://github.com/51ck/frontier-mcp/commit/b408c59cb34fafdf822c5a25b654b2596f0269a3))

### Bug Fixes

* **create:** close three collisions found in the branch review ([63b34d0](https://github.com/51ck/frontier-mcp/commit/63b34d07f7d264774043fd6b8d89fe333142beb0))
* **runtime-check:** create by name in the packaged runtime check (Tijope9) ([c3fcd57](https://github.com/51ck/frontier-mcp/commit/c3fcd577fe9019331f6241967be378c6cdbfa945))

## [1.0.1](https://github.com/51ck/frontier-mcp/compare/v1.0.0...v1.0.1) (2026-11-15)

### Bug Fixes

* refuse an Effort slug that escapes the storage directory ([50c2408](https://github.com/51ck/frontier-mcp/commit/50c240851ac12fc7a8ed22842256dd0961cc88ec))

## [1.0.0](https://github.com/51ck/frontier-mcp/compare/v0.6.0...v1.0.0) (2026-11-13)

### ⚠ BREAKING CHANGES

* migrate_effort no longer accepts `rename`; filenames
  never change. MigrationChange drops fromName/toName for `filename`, and
  MigrationReport drops `renamed` for `directory`.
* the Board warning reads "are Foreign" and get_tickets flags
  "foreign" instead of "legacy".

### Features

* get_tickets surfaces Unimported keys on any Ticket (T102) ([db45862](https://github.com/51ck/frontier-mcp/commit/db4586213225168ef82cefa93cb4b8e3cfca455e))
* list_efforts explains a repository with no tracker (T105) ([2e48fc8](https://github.com/51ck/frontier-mcp/commit/2e48fc810077c8e446a62b6c3e13e116381b1a10))
* migrate_effort previews by handle, drops rename (T69) ([ed302c1](https://github.com/51ck/frontier-mcp/commit/ed302c16a163b84300e4519ad59ba8a8e26ea8b7))
* **setup:** Claude Code client target and a config doctor (T93) ([63c10b0](https://github.com/51ck/frontier-mcp/commit/63c10b00b1b4f19bf4062ccf6bbc22e220af7a14))
* the Board counts resolved, dropped and claimed Tickets missing their field (T85) ([baedcce](https://github.com/51ck/frontier-mcp/commit/baedcce249ed29f327fa852a0a0376b0041981c9))
* update_ticket drop_keys removes named Unimported keys (T103) ([2929008](https://github.com/51ck/frontier-mcp/commit/29290085f46b0a1fa6039fba155141f9c8a93460))

### Bug Fixes

* a file where .scratch/ belongs is not an absent tracker (T105) ([3f2e5fe](https://github.com/51ck/frontier-mcp/commit/3f2e5feda26a91258318b7a00699d18b43974ec5))
* a prose Edge never lands on another Effort by prefix (T82) ([7fededc](https://github.com/51ck/frontier-mcp/commit/7fededc4f9fe6657137100744427128cfbfb618b))
* a sub-slice never coarsens onto its own Ticket; a nested one stays whole (T82) ([c7a2a05](https://github.com/51ck/frontier-mcp/commit/c7a2a052e9cc20b4229bf50f4d6a2f5f39d2317b))
* a sub-slice reference is coarsened only within its own Effort, decided at scan (T82) ([0d89e16](https://github.com/51ck/frontier-mcp/commit/0d89e16a5115143039d42abeeea0c5d0739de31f))
* count a claim with no claimed_at; pin the lifecycle counts that matter (T85) ([5af40a1](https://github.com/51ck/frontier-mcp/commit/5af40a13d403329c0f6d1913497bc15c2646ba6b))
* drop_keys compares surviving values, not just key names (T103) ([0c1ba35](https://github.com/51ck/frontier-mcp/commit/0c1ba35bddae41df502db166bde02e64318e7f59))
* drop_keys reads its cut back and refuses one that damages the fence (T103) ([6fc33cf](https://github.com/51ck/frontier-mcp/commit/6fc33cfab12082350e75623719283cc4078505a1))
* migration holds its guards until every write settles; unambiguous report labels (T69) ([6b1e0e2](https://github.com/51ck/frontier-mcp/commit/6b1e0e21a586099d364364298240998dfc3a50db))
* refuse a multi-line add_fog or rule_out (T98) ([836bb4b](https://github.com/51ck/frontier-mcp/commit/836bb4b082eb96ffd89583e014ed61c74a68b25f))
* refuse U+2028/U+2029 in add_fog and rule_out (T98) ([50a32aa](https://github.com/51ck/frontier-mcp/commit/50a32aa8ebacb741a3f066db8a92defe25d35c92))
* **setup:** label the Windows command as PowerShell, double curly quotes (T93) ([149ee80](https://github.com/51ck/frontier-mcp/commit/149ee809b53cb1a45cd0638c5686697d3b8fa106))
* **setup:** per-client doctor failures and quoting (T93) ([0e5dc83](https://github.com/51ck/frontier-mcp/commit/0e5dc838a00ab402170bc88a469ce56999b83c2a))
* **setup:** restore on failed replace, refuse Windows shim, honest doctor (T93) ([598705f](https://github.com/51ck/frontier-mcp/commit/598705fb4e768fb7c5248f800e0b81b7165ec086))
* show the whole fence when an unimported entry cannot be cut cleanly (T102) ([fd07bf2](https://github.com/51ck/frontier-mcp/commit/fd07bf2754acb36bf10501b645bce4c1f940050a))
* state the Foreign predicate as implemented; get_tickets names the bare id (T77) ([b1ade0f](https://github.com/51ck/frontier-mcp/commit/b1ade0f68063f166fac84d44927c93b5bf185bb0))
* the Board says where a foreign-fenced Ticket's fields came from (T104) ([b919c4b](https://github.com/51ck/frontier-mcp/commit/b919c4bfd62c672260ca04dde8fdeac43abc6f21))
* **watcher:** survive a directory replaced by a file on Linux (T99) ([fe2cb0d](https://github.com/51ck/frontier-mcp/commit/fe2cb0d98db48e1045bb77d33b0fbc55cb8bc793)), references [nodejs/node#66791](https://github.com/nodejs/node/issues/66791)

### Code Refactoring

* Legacy becomes Foreign (T77) ([3451b97](https://github.com/51ck/frontier-mcp/commit/3451b975bf9560a6ffe000491f2e642c81047354))

## [0.6.0](https://github.com/51ck/frontier-mcp/compare/v0.5.0...v0.6.0) (2026-11-12)

### Features

* **ids:** warn on a duplicate id on read and refuse it on write ([7255874](https://github.com/51ck/frontier-mcp/commit/7255874c2df43db2470b793d66f10321faf77ff4))
* **ids:** warn on every create under a <N>-only id pattern ([31c70fe](https://github.com/51ck/frontier-mcp/commit/31c70feb0388574eb2209b53116b18a8eb0ec4cb))
* **read:** get_tickets surfaces a foreign fence without writing it ([4d2e474](https://github.com/51ck/frontier-mcp/commit/4d2e474cf6808cb21caa3e92cea62be0ae0e3eca))

### Bug Fixes

* **ids:** keep a duplicated Ticket off the Frontier ([3e6c2b6](https://github.com/51ck/frontier-mcp/commit/3e6c2b6c566dd1fbae422b54f5dac0ddcd4a568a))
* **ids:** keep duplicate claimants on their id and never write to detect one ([a77e7a0](https://github.com/51ck/frontier-mcp/commit/a77e7a0d5f80eedb29e3a8b5c375b079392bad6d))

## [0.5.0](https://github.com/51ck/frontier-mcp/compare/v0.4.1...v0.5.0) (2026-11-12)

### Features

* **ids:** mint from the compiled id pattern (T65) ([210a31a](https://github.com/51ck/frontier-mcp/commit/210a31a1d50eee954f0505387000b6fe64558b3d))
* **ids:** read and compile id_pattern from frontier.yml ([f06d03f](https://github.com/51ck/frontier-mcp/commit/f06d03f3999d5b954c97f7eea59542d9ddef0527))

### Bug Fixes

* **ids:** refuse a key naming an existing Ticket; steady the random tests ([1babcf3](https://github.com/51ck/frontier-mcp/commit/1babcf3d7003f82adf16222863b956492c2f6e0d))
* **map:** refuse a GENERATED marker in a Map value ([525c0d4](https://github.com/51ck/frontier-mcp/commit/525c0d4afceb290ad286f840d15b9f7f2d16f720))
* **map:** refuse Map values holding a level-2 heading ([3839134](https://github.com/51ck/frontier-mcp/commit/3839134bcdd8e6176edccf5934344f6bfbdb9b16))
* **runtime-check:** read the minted id instead of assuming T1 ([d81a84b](https://github.com/51ck/frontier-mcp/commit/d81a84bb71b5d5b57556e17ab5979aee9fd1b8dc))

## [0.4.1](https://github.com/51ck/frontier-mcp/compare/v0.4.0...v0.4.1) (2026-09-16)

### Bug Fixes

* **setup:** align the published bootstrap ([0db4822](https://github.com/51ck/frontier-mcp/commit/0db4822a59f6119ba4a6cfcbbe0661b272d01c50))

## [0.4.0](https://github.com/51ck/frontier-mcp/compare/v0.3.1...v0.4.0) (2026-09-16)

### Features

* add standalone runtime setup ([73f0396](https://github.com/51ck/frontier-mcp/commit/73f03967aa2809c1cd02242e1978380b9da2c45b))
* detect foreign fences; add reopen/release ([7147352](https://github.com/51ck/frontier-mcp/commit/7147352e86ec2248bd6baded5002a5b91befdc56))
* discover managed Node runtimes ([abf92c6](https://github.com/51ck/frontier-mcp/commit/abf92c6802650004471ab9ac37affe400e4ec4f9))
* **setup:** select verified project runtimes ([0fa6029](https://github.com/51ck/frontier-mcp/commit/0fa602906b3c3d2fd10075daf4f3bc9512d7cc2a))
* **setup:** verify managed runtimes ([dcc9a0a](https://github.com/51ck/frontier-mcp/commit/dcc9a0a801aedb26a1529f9ee8f8d7c49e6c30e0))

### Bug Fixes

* diagnose runtime CI and support native pnpm ([2190503](https://github.com/51ck/frontier-mcp/commit/219050356763db96afc77a2dc51292dc0ac11d3e))
* exit when the stdio client disconnects ([eb00c0f](https://github.com/51ck/frontier-mcp/commit/eb00c0f3736574521d5870b0c15392c09e387832))
* handle Windows filesystem races ([6c57a2d](https://github.com/51ck/frontier-mcp/commit/6c57a2d560c5cb4da6bd599e63380ff4696e5d6b))
* initialize tracker before id reservation ([d087c8e](https://github.com/51ck/frontier-mcp/commit/d087c8eb1249faa10c2cbfb13f41ee9025758147))
* **setup:** accept bounded launcher shutdown ([0d76b67](https://github.com/51ck/frontier-mcp/commit/0d76b678e1fee5f44ae9c981014e98ef26e2dc7e))
* **setup:** close Windows launcher trees ([b180317](https://github.com/51ck/frontier-mcp/commit/b180317c16d625bbdd6403584cbcbcff139e45fd))
* **setup:** retry transient preflight cleanup ([664d7e6](https://github.com/51ck/frontier-mcp/commit/664d7e6844035beb3ac9a254e205bfccc7593772))

## [0.3.1](https://github.com/51ck/frontier-mcp/compare/v0.3.0...v0.3.1) (2026-08-20)

### Bug Fixes

* declare the tool side effects that were defaulting to true ([d561a1c](https://github.com/51ck/frontier-mcp/commit/d561a1c3adf73f43dc136eb5184f0e0888c26e53))
* **map:** render a gist containing $ patterns verbatim ([5fbf9a9](https://github.com/51ck/frontier-mcp/commit/5fbf9a93082026a96ff55baa9baef6bed738bfe7))

## [0.3.0](https://github.com/51ck/frontier-mcp/compare/v0.2.1...v0.3.0) (2026-08-13)

### Features

* **ci:** let the release dispatch derive its own increment ([de7ecd7](https://github.com/51ck/frontier-mcp/commit/de7ecd7d1cbc23f1a1e746367de1215c5dbd5d1f))
* move onto the v2 scoped SDK family ([dba3051](https://github.com/51ck/frontier-mcp/commit/dba30511db506a7d92dbe35c920fea62296cc7fa))

## [0.2.1](https://github.com/51ck/frontier-mcp/compare/v0.2.0...v0.2.1) (2026-08-11)

### Bug Fixes

* report the published version in the handshake ([c46b3f5](https://github.com/51ck/frontier-mcp/commit/c46b3f56d6b2178df7e9f34a32adee0eabae5ca7))

## [0.2.0](https://github.com/51ck/frontier-mcp/compare/v0.1.0...v0.2.0) (2026-08-11)

### Features

* **T11,T31:** a write names the workspace it resolved ([9237c2c](https://github.com/51ck/frontier-mcp/commit/9237c2c93c019d368bc9c646b1cd9a78c3aa7a66))
* **T27:** bodies are fetched by id through the driver ([8e76021](https://github.com/51ck/frontier-mcp/commit/8e760214e8b5572ea578a5e30b403c60951acd50))
* **T28:** the storage directory is a driver construction parameter ([24294f7](https://github.com/51ck/frontier-mcp/commit/24294f7d95f3091989d1fcdd79b26552540959ed))

### Bug Fixes

* **release:** publish past pnpm's own clean-tree check ([e26d441](https://github.com/51ck/frontier-mcp/commit/e26d44118958df530e1b5643e2cb752e52ad1eee))
* **T10:** a dangling .git symlink still marks a root ([218ee39](https://github.com/51ck/frontier-mcp/commit/218ee391d907ec452d9dede217e99ea78d6726e5))
* **T10:** a git worktree is its own workspace ([de3b13e](https://github.com/51ck/frontier-mcp/commit/de3b13e3ae7693e1b6e069524ca8c714795a9f33))
* **T31:** migrate_effort names the workspace only when it wrote ([2b943de](https://github.com/51ck/frontier-mcp/commit/2b943dea5e397fb1b35e0957586f3985918ff874))
* **T32:** the watcher settles after it attaches ([d4d8d93](https://github.com/51ck/frontier-mcp/commit/d4d8d93a462125d8e7006f8e718598153b3ee200))
