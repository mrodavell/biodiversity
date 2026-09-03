// Campuses that are geographically close enough on the map that visitors
// should see each other's recorded species by default, even though they are
// separate campus records with separate boundaries. Keyed and valued by
// campus id (as strings, since campusId arrives as a string from the URL).
export const linkedCampusIds: Record<string, string[]> = {
  '7': ['9'], // Alubijid <-> Alubijid Agila S&T Park
  '9': ['7'],
};

export const getCampusIdsToQuery = (campusId: string | number | undefined | null): string[] => {
  if (!campusId) return [];
  const id = String(campusId);
  return [id, ...(linkedCampusIds[id] ?? [])];
};
