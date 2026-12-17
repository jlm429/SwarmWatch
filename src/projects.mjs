// These fixed records contain only synthetic display fields. No workspace input.
const profiles = new Map([
  ['alpha', {
    epic: 'A-12', milestone: 'Design approval', ownerPending: true,
    eventAt: '2026-01-12T15:30:00.000Z',
    review: {
      gate: 'Design', roles: ['PM','Architect','Designer','Security','UX','CTO'], status: 'closed', verdict: 'passed',
      rounds: [{ blockers: 2, approvals: 4 }, { blockers: 0, approvals: 6 }],
    },
  }],
  ['beta', {
    epic: 'B-21', milestone: 'Release readiness', ownerPending: false,
    eventAt: '2026-01-14T18:10:00.000Z',
    review: {
      gate: 'Plan', roles: ['plan-reviewer'], status: 'active',
      rounds: [{ blockers: 1, approvals: 2 }],
    },
  }],
])

const tasks = [
  { parent: 'A-12', id: 'A-13', title: 'Define scope', status: 'closed' },
  { parent: 'A-12', id: 'A-14', title: 'Review architecture', status: 'closed' },
  { parent: 'A-12', id: 'A-15', title: 'Resolve findings', status: 'closed' },
  { parent: 'B-21', id: 'B-22', title: 'Prepare test data', status: 'closed' },
  { parent: 'B-21', id: 'B-23', title: 'Validate migration', role: 'coder', status: 'active' },
  { parent: 'B-21', id: 'B-24', title: 'Run release checks', status: 'blocked', blockedBy: ['B-23'] },
]

const count = value => Number.isSafeInteger(value) && value >= 0

export function projectReview(record) {
  if (!['Design', 'Plan'].includes(record?.gate) || !Array.isArray(record.rounds)) return null
  const rounds = []
  for (const round of record.rounds) {
    if (!count(round?.blockers) || !count(round?.approvals)) return null
    rounds.push({ blockers: round.blockers, approvals: round.approvals })
  }
  let outcome = 'unknown'
  if (record.status === 'active') outcome = 'pending'
  if (record.status === 'closed' && record.verdict === 'passed') outcome = 'passed'
  return { gate: record.gate, outcome, rounds }
}

export function project(id) {
  const profile = profiles.get(id)
  if (!profile) return null
  const { epic, milestone, ownerPending, eventAt, review } = profile
  return {
    id, epic, milestone, ownerPending, eventAt,
    observedAt: new Date().toISOString(), source: 'Synthetic records', evidence: 'recorded',
    tasks: tasks.filter(task => task.parent === epic)
      .map(({ id, title, status, role = null, blockedBy = [] }) => ({ id, title, status, role, blockedBy: [...blockedBy] })),
    review: { ...projectReview(review), roles: [...review.roles] },
  }
}

// Static UI example only. It never enters the live observer or the heartbeat path.
export const exampleTree = {
  state:'demo', observedAt:null,
  rows:[
    {id:'s1',parentId:null,role:'orchestrator',review:null,status:'approval',model:'gpt-5.4',effort:'high',
      turnStatus:'inProgress',durationMs:null,tokens:3280},
    {id:'s2',parentId:'s1',role:'design-reviewer',review:{specialty:'security',round:1},status:'idle',model:'gpt-5.4',effort:'medium',
      turnStatus:'completed',durationMs:12840,tokens:1860},
    {id:'s3',parentId:'s1',role:null,review:{specialty:'architect',round:2},status:'active',model:null,effort:null,
      turnStatus:'inProgress',durationMs:null,tokens:null}
  ]
}
