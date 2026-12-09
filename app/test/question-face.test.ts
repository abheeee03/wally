import { describe, expect, it } from 'vitest'

import { createPixelQuestionFaceGroup, QUESTION_PIXEL_GRID, visorYAt } from '@/features/caretaker/lib/question-face'

describe('question-face', () => {
  it('builds a symmetric 8x10 pixel question mark mesh group', () => {
    const group = createPixelQuestionFaceGroup()
    const expectedPixels = QUESTION_PIXEL_GRID.join('')
      .split('')
      .filter((c) => c === '#').length

    expect(group.name).toBe('Bot_Question_Face')
    expect(group.children).toHaveLength(expectedPixels)
  })

  it('places pixels smoothly along the curved visor surface', () => {
    const centerY = visorYAt(0, 0.688)
    const edgeY = visorYAt(0.08, 0.688)

    expect(centerY).toBeCloseTo(-0.282, 4)
    expect(edgeY).toBeGreaterThan(centerY)
  })
})
