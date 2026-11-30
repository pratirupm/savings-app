import type { AppData, Entry, Goal, GoalProgress } from './types'
import { compareMonthKeys, todayMonthKey } from './dates'

export function goalTaggedNet(entries: Entry[], goalId: string): number {
  return entries.reduce((total, entry) => {
    if (entry.goalId !== goalId) return total
    if (entry.type === 'saving') return total + entry.amountPaise
    if (entry.type === 'saving_adjustment') return total - entry.amountPaise
    return total
  }, 0)
}

export function monthsRemainingInclusive(targetMonth: string, currentMonth = todayMonthKey()): number {
  if (targetMonth < currentMonth) return 0
  const [targetYear, targetNumber] = targetMonth.split('-').map(Number)
  const [currentYear, currentNumber] = currentMonth.split('-').map(Number)
  return (targetYear - currentYear) * 12 + (targetNumber - currentNumber) + 1
}

export function goalProgressFor(goal: Goal, data: AppData): GoalProgress {
  const taggedPaise = goalTaggedNet(data.entries, goal.id)
  const progressPaise = Math.max(0, goal.openingPaise + taggedPaise)
  const remainingPaise = Math.max(0, goal.targetPaise - progressPaise)
  const percent =
    goal.targetPaise > 0
      ? Math.max(0, Math.min(1, progressPaise / goal.targetPaise))
      : null
  const currentMonth = todayMonthKey()

  let status: GoalProgress['status'] = 'on-track'
  if (goal.targetPaise > 0 && progressPaise >= goal.targetPaise) {
    status = progressPaise > goal.targetPaise ? 'overfunded' : 'funded'
  } else if (goal.targetMonth && compareMonthKeys(goal.targetMonth, currentMonth) < 0) {
    status = 'overdue'
  }

  let requiredMonthlyPaise: number | null = null
  if (remainingPaise === 0) {
    requiredMonthlyPaise = 0
  } else if (goal.targetMonth) {
    const months = monthsRemainingInclusive(goal.targetMonth, currentMonth)
    requiredMonthlyPaise =
      months > 0 ? Math.max(1, Math.ceil(remainingPaise / months)) : remainingPaise
  }

  return {
    goal,
    taggedPaise,
    progressPaise,
    remainingPaise,
    percent,
    requiredMonthlyPaise,
    status,
  }
}

export function allGoalProgress(data: AppData): GoalProgress[] {
  return data.goals
    .map((goal) => goalProgressFor(goal, data))
    .sort((left, right) => {
      if (left.goal.archived !== right.goal.archived) return left.goal.archived ? 1 : -1
      if (left.goal.targetMonth && right.goal.targetMonth) {
        return left.goal.targetMonth.localeCompare(right.goal.targetMonth)
      }
      if (left.goal.targetMonth) return -1
      if (right.goal.targetMonth) return 1
      return left.goal.createdAt.localeCompare(right.goal.createdAt)
    })
}

export function activeGoals(data: AppData): GoalProgress[] {
  return allGoalProgress(data).filter((progress) => !progress.goal.archived)
}

export function spotlightGoal(data: AppData): GoalProgress | null {
  const goals = activeGoals(data)
  return goals[0] ?? null
}

export function totalSavings(data: AppData): number {
  return data.entries.reduce((total, entry) => {
    if (entry.type === 'saving') return total + entry.amountPaise
    if (entry.type === 'saving_adjustment') return total - entry.amountPaise
    return total
  }, 0)
}

export function unassignedSavings(data: AppData): number {
  const tagged = data.goals.reduce(
    (total, goal) => total + goalTaggedNet(data.entries, goal.id),
    0,
  )
  return Math.max(0, totalSavings(data) - tagged)
}
