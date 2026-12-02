import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { LANGS, DERIVED_LOCALES, INSTR_LANGS, EXERCISE_NAME_LANGS } from './i18n-core.js'
import { localePacks, instrPacks, exerciseNamePacks, descPacks } from './i18n-packs.js'

const own = Object.keys(LANGS).filter(l => l !== 'en' && !(l in DERIVED_LOCALES))
const keys = packs => Object.keys(packs).sort()
const onDisk = dir => readdirSync(new URL('../' + dir, import.meta.url)).filter(f => f.endsWith('.js') && !f.includes('.test.')).map(f => '../' + dir + '/' + f).sort()

describe('i18n pack loaders', () => {
  it('has a loader for every language', () => {
    for (const l of own) expect(localePacks, l).toHaveProperty(['../locales/' + l + '.js'])
    for (const l of INSTR_LANGS) expect(instrPacks, l).toHaveProperty(['../instr/' + l + '.js'])
    for (const l of EXERCISE_NAME_LANGS) expect(exerciseNamePacks, l).toHaveProperty(['../exercise-names/' + l + '.js'])
    expect(descPacks).toHaveProperty(['../exercise-desc/en.js'])
  })
  it('lists exactly the pack files on disk', () => {
    expect(keys(localePacks)).toEqual(onDisk('locales'))
    expect(keys(instrPacks)).toEqual(onDisk('instr'))
    expect(keys(exerciseNamePacks)).toEqual(onDisk('exercise-names'))
    expect(keys(descPacks)).toEqual(onDisk('exercise-desc'))
  })
})
