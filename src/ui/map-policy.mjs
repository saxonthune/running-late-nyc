// Prototype display policy. Keep transport data independent of cartography.
export const mapPolicy = {
  showTrainLine: true,
  showTrainStops: true,
  showSelectedLegChanges: true,
  selectedStroke: "#735075",
  inactiveStroke: "#858585",
  // Use "mode" to try coloring each selected leg by its transport mode.
  selectedColorBy: "selection",
  modeColors: {
    subway: "#a44523",
    walk: "#34776a",
    bike: "#735075",
    bus: "#9d5825",
    car: "#485e87",
  },
};

export function legStroke(mode, selected) {
  if (!selected) return mapPolicy.inactiveStroke;
  return (
    (mapPolicy.selectedColorBy === "mode" && mapPolicy.modeColors[mode]) ||
    mapPolicy.selectedStroke
  );
}
