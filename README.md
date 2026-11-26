# Running Late NYC

Compare the time to a NYC destination if you stay on the subway or get off and walk, take Citi Bike, catch a bus, or take a car. Enter two addresses or select the exact train you are riding on a live subway map.

Planned web address: `runninglate.saxon.zone`. The first planner module and its tests run locally with `node --test`. Address search, live map selection, street routing and the public site are implementation milestones.

- [Implementation plan](.rhidoc/01-product/02-implementation-plan.md)
- [Autonomous implementation goal](GOAL.md)
- [Standalone bus session handoff](.rhidoc/01-product/03-bus-handoff.md)
- [Interactive architecture walkthrough](.luminous/artifacts/transit-routing/design.html)

## Try the journey comparison

Run `npm ci` and `npm run dev`, then open the URL printed by Vite. Select an itinerary on the map, or pull up the bottom drawer and select from the list. The sample starts on an uptown F train. Times and journey geometry are illustrative. Run `npm run build` to produce the static app in dist.

The [rider features](.rhidoc/01-product/04-rider-features.md) describe the map and drawer under journey comparison. The base map uses a Manhattan subset of Subwhere’s OpenStreetMap street extract and NYC borough boundaries. Street geometry © OpenStreetMap contributors, used under the [Open Database License](https://www.openstreetmap.org/copyright).

Run the browser interaction checks with `npx playwright install chromium` and `npm run test:ui`. An installed Chromium can be used by setting CHROMIUM_PATH.
