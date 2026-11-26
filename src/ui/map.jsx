import { createSignal, onCleanup } from "solid-js";
import { legStroke, mapPolicy } from "./map-policy.mjs";
import geography from "../data/midtown-map.json";
import { summarize } from "../planner/itinerary-summary.mjs";

const xy = ([lon, lat]) => [(lon + 73.99) * 30000, (40.74 - lat) * 39400];
const line = (points) => "M" + points.map((p) => xy(p).join(",")).join("L");
const parks = [
  [
    [-73.9895, 40.7424],
    [-73.9875, 40.7433],
    [-73.986, 40.741],
    [-73.9881, 40.7401],
  ],
  [
    [-73.9915, 40.7356],
    [-73.9898, 40.7363],
    [-73.9882, 40.734],
    [-73.9902, 40.7332],
  ],
];
const districts = [
  [-74.0004, 40.7411, "WEST VILLAGE"],
  [-73.9838, 40.744, "GRAMERCY"],
  [-73.9933, 40.7482, "CHELSEA"],
  [-73.9827, 40.7297, "EAST VILLAGE"],
  [-73.9965, 40.7259, "NOHO"],
  [-73.9894, 40.7325, "UNION SQUARE"],
];
export function JourneyMap(props) {
  const [size, setSize] = createSignal([800, 460]);
  let observer;
  onCleanup(() => observer?.disconnect());
  function observe(element) {
    observer = new ResizeObserver(([entry]) =>
      setSize([entry.contentRect.width, entry.contentRect.height]),
    );
    observer.observe(element);
  }
  const points = props.plan.itineraries.flatMap((option) =>
    option.legs.flatMap((leg) => leg.points.map(xy)),
  );
  points.push(...props.plan.trainLine.points.map(xy));
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  const center = [(left + right) / 2, (top + bottom) / 2];
  const scale = () =>
    Math.max(
      0.05,
      Math.min(
        (size()[0] - 90) / (right - left || 1),
        (size()[1] - 90) / (bottom - top || 1),
        1.12,
      ),
    );
  const origin = xy(props.plan.origin),
    door = xy(props.plan.destination.point);
  function route(option, active) {
    return (
      <g
        class="route"
        data-option={option.id}
        data-selected={String(active)}
        aria-hidden="true"
      >
        {option.legs.map((leg) => (
          <path
            d={line(leg.points)}
            class={"segment " + leg.mode}
            style={{
              stroke: legStroke(leg.mode, active),
              "stroke-width": active ? 6 : 4,
            }}
            onClick={() => props.onSelect(option.id)}
          />
        ))}
        {active &&
          mapPolicy.showSelectedLegChanges &&
          option.legs.slice(1).map((leg) => {
            const [x, y] = xy(leg.points[0]);
            return (
              <circle
                class="leg-change"
                cx={x}
                cy={y}
                r="5"
                fill="white"
                stroke={legStroke(leg.mode, true)}
                stroke-width="3"
              >
                <title>
                  {leg.label} from {leg.from}
                </title>
              </circle>
            );
          })}
        {option.legs.map((leg) => (
          <path
            class="hit"
            d={line(leg.points)}
            onClick={() => props.onSelect(option.id)}
          />
        ))}
      </g>
    );
  }
  return (
    <section class="map" ref={observe} aria-label="Map of itinerary options">
      <svg width="100%" height="100%" aria-label="Manhattan corridor map">
        <g
          transform={`translate(${size()[0] / 2} ${size()[1] / 2}) scale(${scale()}) translate(${-center[0]} ${-center[1]})`}
        >
          <path d={geography.land} fill="#ebe6d9" fill-rule="evenodd" />
          {geography.streets.map((d, i) => (
            <path
              d={d}
              fill="none"
              stroke={i === 0 ? "#f9f6ed" : "#fffdf5"}
              stroke-width={i === 0 ? 6 : 3.4}
            />
          ))}
          {parks.map((poly) => (
            <path d={line(poly) + "Z"} fill="#c5d1b4" />
          ))}
          {districts.map(([lon, lat, name]) => (
            <text class="district" x={xy([lon, lat])[0]} y={xy([lon, lat])[1]}>
              {name}
            </text>
          ))}
          {mapPolicy.showTrainLine && (
            <path
              class="train-line"
              d={line(props.plan.trainLine.points)}
              fill="none"
              stroke={props.plan.trainLine.color}
              stroke-width="11"
              stroke-linejoin="round"
              stroke-linecap="round"
            />
          )}
          {props.plan.itineraries
            .filter((i) => i.id !== props.active)
            .map((i) => route(i, false))}
          {route(
            props.plan.itineraries.find((i) => i.id === props.active),
            true,
          )}
          {mapPolicy.showTrainStops &&
            props.plan.trainLine.stops.map((stop) => {
              const [x, y] = xy(stop.point);
              return (
                <g class="train-stop" pointer-events="none">
                  <circle
                    cx={x}
                    cy={y}
                    r="5"
                    fill="#fffaf1"
                    stroke={props.plan.trainLine.color}
                    stroke-width="2"
                  />
                  <text
                    class="station-name"
                    style={{ "font-size": `${11 / scale()}px` }}
                    text-anchor={
                      x < center[0] - (size()[0] / 2 - 58) / scale()
                        ? "start"
                        : "end"
                    }
                    x={
                      x < center[0] - (size()[0] / 2 - 58) / scale()
                        ? x + 14
                        : x - 12
                    }
                    y={y + 4}
                  >
                    {stop.name}
                  </text>
                </g>
              );
            })}
          <circle
            cx={origin[0]}
            cy={origin[1]}
            r="13"
            fill="#d76233"
            stroke="white"
            stroke-width="3"
          />
          <text class="marker" x={origin[0]} y={origin[1] + 5}>
            {props.plan.trainLine.label}
          </text>
          <text class="station-name" x={door[0] + 13} y={door[1] + 5}>
            E 23 St
          </text>
          <circle
            cx={door[0]}
            cy={door[1]}
            r="10"
            fill="#332f36"
            stroke="white"
            stroke-width="4"
          />
        </g>
      </svg>
      {props.plan.itineraries.map((i) => {
        const [x, y] = xy(i.labelPoint ?? i.legs.at(-1).points[0]);
        return (
          <button
            class="map-label"
            aria-label={"Select " + i.name}
            aria-pressed={String(props.active === i.id)}
            style={{
              background:
                props.active === i.id ? mapPolicy.selectedStroke : "#626262",
              left: `calc(50% + ${(x - center[0]) * scale()}px)`,
              top: `calc(50% + ${(y - center[1]) * scale()}px)`,
            }}
            onClick={() => props.onSelect(i.id)}
          >
            {summarize(i).minutes} min
          </button>
        );
      })}
      <small class="credit">
        © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>{" "}
        contributors
      </small>
    </section>
  );
}
