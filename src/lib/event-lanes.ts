// Side-by-side layout for overlapping event blocks in one day column, like a calendar app's week
// view: blocks that overlap (directly or through a chain) form a cluster, each block gets the
// first free lane, and every block in the cluster shares the cluster's lane count as its width.
// Pure and client-safe.

export interface LaneItem {
  key: string
  start: number
  end: number
}

export interface LanePlacement {
  lane: number
  laneCount: number
}

/** Lane and lane count per item key. */
export function assignLanes(items: readonly LaneItem[]): Map<string, LanePlacement> {
  const placements = new Map<string, LanePlacement>()
  for (const cluster of overlapClusters(items)) placeCluster(cluster, placements)
  return placements
}

function byStartThenLongest(first: LaneItem, second: LaneItem): number {
  return first.start - second.start || second.end - first.end
}

/** Groups of items that overlap through a chain, each in time order. */
function overlapClusters(items: readonly LaneItem[]): LaneItem[][] {
  const clusters: LaneItem[][] = []
  let clusterEnd = Number.NEGATIVE_INFINITY
  for (const item of [...items].sort(byStartThenLongest)) {
    const current = clusters.at(-1)
    if (current === undefined || item.start >= clusterEnd) {
      clusters.push([item])
      clusterEnd = item.end
      continue
    }
    current.push(item)
    clusterEnd = Math.max(clusterEnd, item.end)
  }
  return clusters
}

function placeCluster(cluster: readonly LaneItem[], placements: Map<string, LanePlacement>): void {
  const laneEnds: number[] = []
  const lanes = cluster.map((item) => {
    const free = laneEnds.findIndex((laneEnd) => laneEnd <= item.start)
    const lane = free === -1 ? laneEnds.length : free
    laneEnds[lane] = item.end
    return lane
  })
  cluster.forEach((item, index) => {
    placements.set(item.key, { lane: lanes[index] ?? 0, laneCount: laneEnds.length })
  })
}
