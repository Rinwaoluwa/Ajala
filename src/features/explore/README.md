# Feature: Explore

**FRD coverage:** MOB-080 → MOB-082
**Owner:** _unassigned_ — put your name here when you pick this feature up.

The Explore tab: a full-screen map around where the feed looks, with its pins, a mini card per pin, and the
Explore list (Browse By Interest, Meetups Near You). The map lives here rather than in `map/`,
because API map §7 makes it the Explore tab; `map/` is still the empty scaffold.

## What it calls (docs/api — API map §6–7, spec §2.11–2.13)

| Screen element | Call |
| --- | --- |
| Pins | `GET /map/pins?bbox&type&q` when the map settles; box clamped under 5°, under 20° for a Travel subscriber (`maxBboxSpan`). `q` (a title filter) is plumbed through `useMapPins` but the map has no field for it yet, so it is not sent |
| Where the map looks | `MapPinsDto.origin` + `originSource`: when the origin moves (a teleport, coming home, or a map that opened without the phone's position) the camera follows it |
| Reach | `MapPinsDto.reach`: `radius` (free) only returns pins within 30 km of the origin, so a box past that (`outsideReach`) shows "Activities show within 30 km of you" + **Teleport** (Home's Travel, through the route) instead of "No activities here yet"; `box` (subscribers) returns every pin in the box |
| No location, no teleport | 404 `NO_LOCATION` on the map, the list and search → "Turn on location, or choose a place" (+ **Choose a place** on the map) |
| Type chips, filter sheet | the `type` query, one type or none |
| Bolt ("Happening today") | client-side, over the pins' `startAt` |
| Search city or country | `@core/places` `searchCities` (debounced, cancelled through `AbortSignal`), then `placeDetails` for where the chosen city is — moves the camera; `endPlacesSession` when the search goes away without a choice. `GET /cities` is gone. A `PlacesError` reads "Place search isn't available right now". Pins still come from where the server looks (a free reader then sees the reach note and Teleport) |
| The map's search field | Typed in on the map; the keyboard's Search key runs the search and stays on the map (7 Dec): `GET /search/posts?q=`, the camera flies to what is found and the results come up in a drawer over the map's lower half (see "Searching from the map" below). From 24 Nov the Explore list opened over the whole map with the words instead. The words stay in the field while their results are on the map. One character is too few (search takes 2 to 100): the status line says so. Nothing is asked of the server while typing, as the spec has it ("runs on submit; no typeahead", §2.18) |
| Results under the map's field | **Off** (`RESULTS_HERE` in `MapSearchBar`, 24 Nov). For a day the field listed the first five activities found as someone typed (`GET /search/posts?q=` after a 350 ms pause; choosing one moved the camera to it, `showOnMap`). The code is unchanged and asks nothing while off; backend request B17 is the question it raised. Cities in the same card are a second switch (`SUGGESTIONS_ENABLED`, off since 23 Nov) |
| Mini card | `GET /posts/:id`; the place line is `placeName`, else `localityLabel` ("Lagos, Nigeria"); `placeId`, `formattedAddress`, `countryCode` are mapped too (same on the list's cards) |
| RSVP (· price, when there is one) / Join | `POST /posts/:id/rsvp`, optimistic, rolled back on a refusal. A private post asks its host first; its button says **Join** too (24 Nov: "Request to join" broke over two lines beside Preview) and reads Requested once sent. The card's two buttons sit side by side while both labels fit on a line each, and stack when they would not |
| … on a post with `externalUrl` | the link opens and `POST /posts/:id/link-click` counts it, then the RSVP as usual |
| "You're hosting" (never Join on your own post) | `isHost`, or `host.id` = your id from `GET /me` (backend answers B9) |
| Before you RSVP | local only: shown before the first RSVP, remembered per install (AsyncStorage) |
| Report activity | `POST /posts/:id/report` — see the reason mapping in `exploreRules.ts`. 409 already reported; 400 `VALIDATION_FAILED` is your own post, or (naming `details`) "other" with nothing written; 403 `REPORTING_PAUSED` ("you can still block") |
| Browse By Interest | `GET /interests` |
| Meetups Near You, no interest | `GET /feed?type=meetup` (infinite) — search refuses a call with neither words nor interests |
| Meetups Near You, an interest chosen | `GET /search/posts?interestIds=<id>&type=meetup` (infinite) |
| The list's search box | Pinned at the top of the full-height sheet. `GET /search/posts?q=` when a search is run (the keyboard's Search key, the "Search for …" row, or a past search; 2–100 characters, a hint under 2). Results, any type, take the page until Cancel or the box is cleared; "Show more" pages; at 100 results it asks to narrow the search. Nothing found says where search looked (within 30 km) and offers Clear search. It finds activities only: the People results that sat beside them were removed on 25 Nov (product), with the code that called `GET /search/people`. It is the list's own search: the map's field no longer opens the list (7 Dec), so the list always opens on its browse page |
| A card in the list | `ListedPostCard`: the app's list card (`PostListCard`), the one the home feed's posts are, so a post looks the same in both places (24 Nov). Its photos at the head when it has any (`CardPhotos`: a frame the first photo's own shape, from 3:4 upright to 1.91:1 wide, each photo whole in it as Instagram shows it (7 Dec), swiped between; a tap opens it full screen, whole, where it can be zoomed, as on Home: 3 Dec, it opened the post before), the type's tag, the title, the price when it has one (`price` on the list's own data, with about what it comes to in the reader's currency beside it), when and where on a line each, and **Join** under them at the end of its own line (`JoinPill`: `POST` / `DELETE /posts/:id/rsvp`, the first RSVP asking "Before you RSVP" inside the sheet). No Comment or Save row and no menu: both actions are on the post. The card is a quick look (product, 24 Nov): the host's words are on the post and not here, so a card asks the server for nothing of its own. The card no longer says how many are going or how far away it is: the feed's card does not. A place too long for its line, or larger text, runs on to the next line: nothing is cut short (see `PostListCard`) |
| Recent searches | Kept on the phone (`recentSearchStore`, AsyncStorage, per account, the latest 6): shown when the box is tapped, removable one by one or all. A search run from the map's field is kept with them |
| Suggestions while typing | Worked out on the phone from the recent searches and `GET /interests` (`startingWith`): the API has no typeahead, so nothing is asked per keystroke. An interest picked there is Browse By Interest |

Every map, post, feed and search call sends `X-Client-Location`. `GET /explore/meetups` was
removed from the API.

A plain 409 outside a report (an RSVP on a post that stopped being live, or on your own post) reads
as `conflict`: the card says it changed and re-reads the post.

Since the backend answers of Nov 9 2026: every post joins by RSVP (`joinMode` and
`EXTERNAL_BOOKING` are gone), shared cost is gone, and a card shows the price or nothing — "RSVP",
not "RSVP · Free", because no price is not the same as free. A Plan never has a price.

Explore search and Meetups Near You are unchanged by the Swagger sync apart from the page shape
(`origin`/`originSource` instead of `city`) and `NO_LOCATION`.

## Query keys and teleport

Answers that depend on where the server looks are keyed under the spec's prefixes (§7.4), not
under `explore`: pins under `mapPins`, searches (by words or interest) under `searchPosts`, and the
feed's meetups under `feed`. Home's Travel resets those three prefixes after a teleport or coming
home, which is how the map and the list follow a teleport without either feature importing the
other.

## Gaps in the API (flagged)

- **Pins have no photo or counts** (`MapPinDto`), so a pin shows its type's glyph, not the post's
  photo, and the design's "Full" tag is not drawn.
- **Report reasons**: the design lists nine, the API takes five. Spam and Inappropriate go as
  themselves, the rest as `other`; every ticked reason is written at the head of `details`.
- **The filter button** opens the same two filters as the chips and the bolt, in words.

## Boundary rules

- Everything in this folder is private **except** what `index.ts` exports. Other features import
  `@features/explore` and nothing deeper.
- `presentation/` may import `domain/`. `data/` may import `domain/`. **`domain/` imports nothing**
  from either side, and no React/Expo/network packages at all.
- A screen talks to a hook (the view model). A hook calls use cases. Only a repository implementation
  touches the network, the cache or the device.
- Anything two features both need gets promoted to `src/shared/` in its own PR — never imported
  sideways from another feature folder.

## Expected files

```
explore/
├── data/
│   ├── datasources/remote/     REST services over core/api
│   ├── datasources/local/      cache + draft/offline persistence
│   ├── dto/                    wire shapes, from the spec in docs/api
│   ├── mappers/                DTO ↔ entity
│   └── repositories/           implementations of the domain contracts
├── domain/
│   ├── entities/               MapPin, PostPreview, Interest, ListedPost
│   ├── repositories/           contracts (interfaces) the data layer implements
│   └── usecases/               loadPins, loadPost, join, reportPost, loadMeetups, searchPosts, searchPlaces, placeLocation, …
└── presentation/
    ├── screens/                ExploreScreen (map, mini card, dialogs, Explore list sheet, results drawer)
    ├── components/             dumb UI, props in / callbacks out
    ├── hooks/                  view models: own state, call use cases, emit events
    ├── state/                  one state type per screen + one-shot event channel
    └── navigation/             this feature's route list and params
```

## Notes

Curation weights come from the backend; the client never re-ranks. The map SDK (react-native-maps:
Google Maps on both platforms, with `GOOGLE_MAPS_IOS_API_KEY` and `GOOGLE_MAPS_ANDROID_API_KEY` from EAS
environment variables; an iOS build without its key falls back to Apple Maps) is wrapped in
`core/maps`; this feature never imports it directly.

## The Explore list (View List): how it is laid out, and why

One full-height sheet (`Sheet fill`), one scroll area, the search box pinned above it.

| What | Why |
| --- | --- |
| Full height, kept as the content changes | A sheet sized to its content jumps as results arrive. NN/g: a sheet that holds a whole task should be a page, with a visible way out (the × and Cancel) |
| The search box never moves; the list makes room for the keyboard | The box was inside the scrolling content of a sheet that rose with the keyboard, so the keyboard scrolled it out of sight. Apple HIG and Material both keep the field fixed at the top while searching |
| Tapping the box opens search in place, with Cancel beside it | HIG search fields; Material's search view. One obvious way back to browsing |
| Recent searches when the box is empty | HIG ("consider showing recent searches"), Baymard, Algolia: the cheapest search is one not typed again |
| Suggestions while typing come from the phone | The API searches on submit only. Local matches still save typing, and "Search for …" makes the next step plain |
| Nothing found is never a dead end | Baymard, NN/g: say what was searched and where, offer the nearest other thing to do |
| Browse By Interest opens out in place | It opened a second sheet over the first. NN/g: don't stack sheets |
| The interest chosen is the map's own | The list and the map are two views of the same thing (as Airbnb and Google Maps keep them) |
| Meetups Near You reads down, one full-width card each | The design has a row to swipe sideways. Sideways rows hide most of their content and are skipped (Baymard, NN/g on carousels). **A departure from the Figma frame** |
| Back from a result lands on the list, search intact | Baymard: losing the list on the way back is among the most common mobile search failures. The scroll position is not restored yet |

Sources: NN/g "Bottom Sheets" · Apple HIG "Search fields", "Searching" · Material 3 "Search" ·
Baymard "Mobile UX" · Algolia "Mobile search UX" (parts one and two) · Smashing Magazine "Things
users would appreciate in mobile apps" · eBay Playbook "Bottom sheet".

## Searching from the map: the flight and the drawer (7 Dec)

The Search key on the map's field keeps the person on the map. In order:

1. The keyboard goes and the words stay in the field. The status line says "Searching…".
2. Answered, what was found becomes the map's pins (the results that have a place), and the camera
   flies to them (`flyTo` in `@core/maps`), framed in the part of the map between the chips and
   where the drawer will be, with room for a pin and its tag.
3. As the camera slows, 240 ms before it lands, the results drawer comes up over the lower half of
   the screen (`SearchDrawer`, in `MapDrawer`) with the same results listed: the list's own cards,
   "Show more", and the list's words when nothing is found or the search fails. It runs to the foot
   of the screen, in front of the tab bar, which is out of the way until the drawer has gone.
4. The map above the drawer is still in use: it pans and zooms, and a found pin tapped brings its
   card to the top of the drawer. The drawer goes all the way up to just under the field (a drag,
   or a tap on its handle), and back.
5. The search ends when the drawer is closed (its ×, a pull well down, Android's back button), the
   words are changed or cleared, an interest is chosen, or the Explore tab is tapped again (which
   it can be only until the drawer is up and over the tab bar). The map's own pins come back, the
   tab bar with them, and a field still holding the words is emptied.

| What | Why |
| --- | --- |
| The camera draws back, travels and comes down in one movement | It is how Snap Map goes to a place that was searched for. Snap says only that Search finds a Place and that its listing comes up as a tray at the foot of the map; nothing about the motion. Its map is Mapbox's, and Mapbox's `flyTo` is van Wijk and Nuij's path ("Smooth and efficient zooming and panning", 2003): back just far enough to see both ends, across, and down. `flightBetween` (`core/maps/geo.ts`) is that path with Mapbox's own numbers (curve 1.42, 1.2 screenfuls a second, the "ease" curve), lasting 0.45 s to 1.8 s by how far it is. A short hop is a glide with no drawing back |
| The app flies it, a frame at a time | Google Maps has no such move. Its own (`animateToRegion`) is a slide at one height, and on iOS react-native-maps drops the duration it is given: measured, 0.3 to 0.5 s even across 120 km |
| No flight with Reduce Motion | The camera is simply there, and the drawer fades in where it rests. Mapbox does the same (`flyTo` is a jump under `prefers-reduced-motion`) |
| The drawer rests at half the screen | The height both systems recommend for a sheet over a map: Apple's medium detent is about half, and Material's half-expanded ratio is 0.5 by default. The results and the map are both in view |
| It is part of the screen, not a modal (the app's `Sheet` is one) | A modal takes every touch, so the map above it could only be looked at. Apple has `largestUndimmedDetentIdentifier = .medium` for this case (what is behind stays undimmed and in use); Material calls it a standard bottom sheet, which "co-exists" with the main content, a map being its example |
| Half way, a drag on the list raises the drawer before the list scrolls | What Apple's sheets do (`prefersScrollingExpandsWhenScrolledToEdge`, on by default) |
| The results are framed above the drawer by where the camera is put (`cameraShowing`), not by the map's padding | Google Maps does not animate a change of padding: the map would jump as the drawer came up |
| The drawer is told to come up by its handle (`bringUp`), not by a prop | The flight is flown from JavaScript. Drawing the whole screen again as it landed held it still: in a dev build, 13 frames in 872 ms with one gap of 648 ms. Told by its handle, only the drawer's shell is drawn again: 26 frames in 508 ms, the longest gap 69 ms |
| The words stay in the field, and the drawer never covers it | The field is where the search is read, changed and cleared (Apple HIG, "Search fields"), so the drawer's head does not repeat them: it counts what was found |
| A search is by its words alone | `GET /search/posts` takes neither a date nor a price, so the filters are not applied to it, and the chosen interest is let go when one starts. The map shows one thing at a time |
| Nothing found, or the search failed | The drawer comes up where the map is and says so. A search tried again from there and answered is flown to |
| Half way, the list's end has more room (`roomy` in `MapDrawer`) | The drawer is all there, its lower part below the screen, so without it the last card could not be brought to the top when its pin is tapped |
| The drawer is in front of the tab bar, at either height (7 Dec; the bar floated over its foot before) | Both systems put a sheet in front of the bar, and neither puts one behind it. Material: "Bottom sheets, navigation drawers, and keyboards appear in front of the bottom navigation bar, temporarily covering it" (only a snackbar, which is lower, goes behind), and bottom sheets "appear in front of other UI elements". Apple's own sheets are presented over the tab bar, and its guidance for tab bars accepts the bar being covered by what is "temporary and self-contained" (said of a modal; the drawer is not one, but it is both: it lasts as long as the search, and its × or a pull down ends it). Behind the bar, the bar lay across the list: about a fifth of the drawer at half height (82 of 437 points on an iPhone 17). The cost: the tabs cannot be reached until the search is closed |
| The bar steps out of the way of the drawer, rather than the drawer being drawn over it | The bar floats over every page from the tabs' layout, so nothing inside a page can be in front of it. The drawer keeps a number at how far up from the foot of the screen it reaches (`footCover`, the route's `tabBarCover('explore')`), and `FloatingTabBar` is off the foot of the screen, so neither seen nor touched, while that is as high as the bar's top. It looks the same as being drawn over: the bar goes and comes back at once, with no motion of its own, as the drawer's edge passes it, which by the drawer's curves is 20 ms into its rise and 20 ms before the end of its fall. Not chosen: drawing the drawer in the layout's layer, over the bar. The same picture, but the drawer would no longer be part of its page, and would stay where it was when the page is swiped away |
| The number is kept and read on the UI thread, not told through React | The drawer is moved there, so the two change together: in recordings the bar is gone a frame after the drawer's edge passes it and back a frame after the drawer has left, and it follows a finger that drags the drawer down. Told from JavaScript (built first, timed in a dev build), the bar left before the drawer had moved and came back a tenth of a second after it had gone; and React drew its return in one pass with the screen's redraw at the end of a search, 1.6 s after. Only the screen reader's flag goes through React, a few frames later |
| Turned to another page with the drawer up (a swipe from the side of the screen, a link) | Each tab has its own number, and the bar reads the one for the page showing: it is there again once the other page shows more than Explore, as its highlight changes then. Back on Explore the drawer is still up, and the bar out of its way. A sideways drag across the foot of the screen still turns the page there, as it did on the bar |

Sources: Snap, "Snap Map" (privacy by product) and "What are Places on Snap Map?" · Axios, "Mapbox
is helping power Snapchat's new map feature" (Dec 2017) · Mapbox GL JS and MapLibre, `flyTo`
(`camera.ts`) · van Wijk and Nuij, "Smooth and efficient zooming and panning" (IEEE InfoVis 2003) ·
Apple, `UISheetPresentationController` and WWDC21 "Customize and resize sheets in UIKit" ·
Material, "Sheets: bottom" and `BottomSheetBehavior` · Google Maps SDK for iOS, `GMSMapView`
(padding). For the tab bar: Material 1, "Bottom navigation" (m1.material.io) and Material 2,
"Sheets: bottom" · Apple HIG, "Tab bars" and "Sheets" (which says nothing of tab bars) · Apple
Developer Forums, thread 745963 (a system sheet "remains presented over the tab bar"). Not checked:
how Google Maps and Snap Map layer theirs (the pages describing them could not be read).

Not done here: the Explore list's own search box still lists what it finds in the list, and an
interest chip still frames its posts with the map's own short slide (below).

## Choosing an interest on the map

A chip lights the moment it is tapped. The map follows once the chips have been left alone for
280 ms (`INTEREST_SETTLE_MS` in `ExploreScreen`): it asks for that interest's posts and, when they
arrive, eases the camera (650 ms; at once with Reduce Motion) to frame the ones in the person's
area (`regionCovering` in `@core/maps`: within about 1.5° of where the server looks, with room
around them; one post gets a neighbourhood-sized view). Tapping through several interests quickly
asks once and moves once, for the last one. It frames once per choice; after that the map is the
person's to move. An interest with no posts leaves the map where it is.

"Maximum price" in the filters is in the currency of where the person is. Changing it is a Travel
Pro feature (`canChooseCurrency`).
