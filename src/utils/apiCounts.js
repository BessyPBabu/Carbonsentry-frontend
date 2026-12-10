// Total from a settled paginated request; 0 when it failed.
export const countOf = (result) =>
  result.status === "fulfilled" ? result.value.data?.count ?? 0 : 0;
