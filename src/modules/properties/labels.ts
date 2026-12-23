/** One-line room summary shared by the apartment list and the floor cards. */
export function apartmentRoomSummary(apartment: {
  bedrooms?: number;
  bathrooms?: number;
  diningRooms?: number;
  drawingRooms?: number;
  barandas?: number;
  kitchens?: number;
  sizeSqft?: number;
}) {
  return [
    apartment.bedrooms ? `${apartment.bedrooms} bed` : "",
    apartment.bathrooms ? `${apartment.bathrooms} bath` : "",
    apartment.diningRooms ? `${apartment.diningRooms} dining` : "",
    apartment.drawingRooms ? `${apartment.drawingRooms} drawing` : "",
    apartment.barandas ? `${apartment.barandas} baranda` : "",
    apartment.kitchens ? `${apartment.kitchens} kitchen` : "",
    apartment.sizeSqft ? `${apartment.sizeSqft} sqft` : "",
  ]
    .filter(Boolean)
    .join(" · ");
}
