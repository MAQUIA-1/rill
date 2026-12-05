import { RECIPE_VERSION, recipeSchema } from './recipe'

export const starterRecipes = recipeSchema.array().parse([
  {
    version: RECIPE_VERSION,
    name: '한 잔 · 1푸어',
    doseG: 12,
    waterTempC: 92,
    profile: [
      { type: 'step', name: '블룸', waterG: 36, pourSec: 8, waitSec: 30 },
      { type: 'step', name: 'P1', waterG: 156, pourSec: 32, waitSec: 55 },
    ],
  },
  {
    version: RECIPE_VERSION,
    name: '두 잔 · 3푸어',
    doseG: 25,
    waterTempC: 94,
    profile: [
      { type: 'step', name: '블룸', waterG: 70, pourSec: 14, waitSec: 31 },
      { type: 'step', name: 'P1', waterG: 110, pourSec: 22, waitSec: 18 },
      { type: 'step', name: 'P2', waterG: 110, pourSec: 22, waitSec: 18 },
      { type: 'step', name: 'P3', waterG: 110, pourSec: 22, waitSec: 70 },
    ],
  },
])
