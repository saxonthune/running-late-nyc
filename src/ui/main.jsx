import { createSignal } from "solid-js";
import { render } from "@solidjs/web";
import { corridor } from "../data/corridor.mjs";
import { JourneyMap } from "./map.jsx";
import { ItineraryDrawer } from "./drawer.jsx";
import "./style.css";

function JourneyScreen(props) {
  const [selected, setSelected] = createSignal(
    props.plan.referenceItineraryId ?? props.plan.itineraries[0].id,
  );
  return (
    <main>
      <header>
        <div class="brand">
          <span class="logo" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          Running Late <span>NYC</span>
        </div>
        <span class="sample">Sample journey</span>
      </header>
      <section class="trip">
        <div>
          <span class="eyebrow">Destination</span>
          <h1>{props.plan.destination.name}</h1>
        </div>
        <div class="origin">
          <span class="line-id">F</span>
          <span>
            On board <b>Uptown</b>
          </span>
        </div>
      </section>
      <JourneyMap
        plan={props.plan}
        active={selected()}
        onSelect={setSelected}
      />
      <ItineraryDrawer
        plan={props.plan}
        active={selected()}
        onSelect={setSelected}
      />
    </main>
  );
}
render(() => <JourneyScreen plan={corridor} />, document.getElementById("app"));
