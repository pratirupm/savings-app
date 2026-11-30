import { expect, test } from '@playwright/test'

test('onboarding, income, savings, and persistence', async ({ page }) => {
  await page.goto('/')

  await page.getByLabel('Monthly take-home').fill('60000')
  await page.getByRole('button', { name: /Balanced/ }).click()
  await page.getByRole('button', { name: 'Create my month' }).click()

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText(/Plan ₹60,000/)).toBeVisible()

  await page.getByRole('button', { name: 'Add income' }).first().click()
  await page.getByLabel('Amount').fill('60000')
  await page.getByRole('button', { name: 'Save entry' }).click()

  await expect(page.getByText('Savings needed')).toBeVisible()
  await page.getByRole('button', { name: /Pay yourself ₹12,000/ }).click()
  await page.getByRole('button', { name: 'Save entry' }).click()
  await expect(page.getByText('Savings secured')).toBeVisible()

  await page.reload()
  await expect(page.getByText('Savings secured')).toBeVisible()
  await expect(page.getByText(/Plan ₹60,000/)).toBeVisible()
})

test('add an expense and find it in the ledger', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Monthly take-home').fill('60000')
  await page.getByRole('button', { name: 'Create my month' }).click()

  await page.goto('/#/ledger')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await page.getByLabel('Amount').fill('2500')
  await page.getByRole('button', { name: 'Save entry' }).click()

  await expect(page.getByText(/2,500/).first()).toBeVisible()
  await expect(page.getByText('Rent').first()).toBeVisible()
})

test('new entries follow the selected month, not today', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Monthly take-home').fill('60000')
  await page.getByRole('button', { name: 'Create my month' }).click()
  await page.goto('/#/?m=2099-01')
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: 'Add income' }).first().click()
  await expect(page.getByLabel('Date')).toHaveValue('2099-01-01')
})
