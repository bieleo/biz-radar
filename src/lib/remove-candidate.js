// Delete dependants first so an interrupted request can resume from the CRM.
export async function removeCandidate(client, user, candidateId, local) {
  const { entities } = client;
  const ignoreMissing = async (operation) => {
    try { return await operation(); }
    catch (error) {
      if ((error?.status ?? error?.response?.status) !== 404) throw error;
    }
  };
  const candidate = await ignoreMissing(() => entities.Candidate.get(candidateId));
  if (!candidate) return { deleted: true };
  if (user.role !== "admin" && candidate.created_by_id !== user.id) {
    throw new Error("No tienes permiso para eliminar este negocio.");
  }
  const related = ["Audit", "Enrichment", "Proposal", "Activity"];
  if (local) related.push("Task");
  for (const name of related) {
    const records = entities[name];
    let rows;
    do {
      ({ items: rows } = await records.filter({ candidate_id: candidateId }, { limit: 50 }));
      for (const row of rows) await ignoreMissing(() => records.delete(row.id));
    } while (rows.length === 50);
  }
  await ignoreMissing(() => entities.Candidate.delete(candidateId));
  return { deleted: true };
}
