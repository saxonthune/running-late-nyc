---
title: Rider features
summary: Nested rider features, requirements for review and shared journey vocabulary.
tags: [features, requirements, map, drawer]
deps: []
---

# Rider features

## Vocabulary

The UI calls each feasible choice an **option**. The domain calls it an **itinerary**. A **journey plan** holds the alternatives for a common origin, time and destination. An itinerary has ordered **legs**. Each leg describes one ride or walk between **places**. A **route** identifies a transit service, a **trip instance** identifies a specific run on its service day, and a **stop visit** identifies one call on that run. A **reference itinerary** supplies the comparison arrival. The rider can inspect a different itinerary while keeping that reference.

The feature hierarchy below records rider intent. A pending marker means the wording is ready for review. Delivery status and the Solid 2 trial are in doc01.02.

## Journey planning

```yaml rhidoc-feature
prefix: JP
name: Journey planning
description: Riders can compare ways to reach their destination.
```


### Blank view

```yaml rhidoc-feature
prefix: BLANK
name: Blank view
description: Riders can start a journey from the map.
parent: JP
```

- **BLANK1.** [p] The app offers a blank view before a journey is set up.

### Starting a journey

```yaml rhidoc-feature
prefix: ENTRY
name: Starting a journey
description: Riders can begin with addresses or with the train they are already riding.
parent: JP
```

- **ENTRY1.** [p] A rider can plan from a start address to a destination address.
- **ENTRY2.** [p] A rider can select their exact train on a live subway map.
- **ENTRY3.** [p] Both entries resolve to a selected train.
- **ENTRY4.** [p] Address entry can yield multiple candidate trains.

#### Journey setup

```yaml rhidoc-feature
prefix: SETUP
name: Journey setup
description: Riders can establish their starting point and destination.
parent: ENTRY
```

- **SETUP1.** [p] The app offers a view for setting up the journey endpoints.

### Comparing options

```yaml rhidoc-feature
prefix: OPT
name: Comparing options
description: Riders can compare their subway itinerary with alternatives at its stops.
parent: JP
```

- **OPT1.** [p] The comparison includes the subway itinerary.
- **OPT2.** [p] The rider can compare walking, Citi Bike, bus and car finishes at subway stops.
- **OPT3.** [p] Car travel time serves as a rideshare estimate.

#### Viewing itineraries

```yaml rhidoc-feature
prefix: RESULT
name: Viewing itineraries
description: Riders can inspect the itineraries for the journey they set up.
parent: OPT
```

- **RESULT1.** [p] The app offers a view for browsing the journey’s itineraries.

#### Itinerary map

```yaml rhidoc-feature
prefix: MAP
name: Itinerary map
description: Riders can see their options in geographic context and choose one.
parent: OPT
```

- **MAP1.** [p] The map shows multiple itineraries together.
- **MAP2.** [p] Pressing an inactive itinerary on the map selects it.
- **MAP3.** [p] The map uses a two-dimensional view.
- **MAP4.** [p] The interface uses the flat color treatment of the Luminous Portable artifact.

- **MAP5.** [p] The map keeps the current train line and its stops visible when the rider selects another itinerary.
- **MAP6.** [p] The map can show itinerary-specific details only while that itinerary is selected.
- **MAP7.** [p] Inactive itinerary paths use grey.
- **MAP8.** [p] The selected itinerary is highlighted with color.

#### Options drawer

```yaml rhidoc-feature
prefix: LIST
name: Options drawer
description: Riders can browse their itinerary choices in a list.
parent: OPT
```

- **LIST1.** [p] The rider can pull up a drawer from the bottom of the screen.
- **LIST2.** [p] The drawer lists the available itineraries.
