import assert from 'node:assert'

import { RegularExpression } from '@cucumber/cucumber-expressions'

import { ExpressionBuilder } from '../../src/language/ExpressionBuilder.js'
import type { Source } from '../../src/language/types.js'
import { WasmParserAdapter } from '../../src/WasmParserAdapter.js'

describe('scalaLanguage', () => {
  describe('step definitions', () => {
    let expressionBuilder: ExpressionBuilder
    before(async () => {
      const parserAdapter = new WasmParserAdapter('dist')
      await parserAdapter.init()
      expressionBuilder = new ExpressionBuilder(parserAdapter)
    })

    function isRegularExpression(content: string): readonly boolean[] {
      const source: Source<'scala'> = { languageName: 'scala', content, uri: 'file:///Test.scala' }
      const result = expressionBuilder.build([source], [])
      assert.deepStrictEqual(result.errors, [])
      return result.expressionLinks.map(({ expression }) => expression instanceof RegularExpression)
    }

    const cases: Record<string, [string, boolean]> = {
      'a ^-only anchor to be a regular expression': [step('^starts with'), true],
      'a $-only anchor to be a regular expression': [step('ends with$'), true],
      'a ^ in the middle to stay a cucumber expression': [step('cost ^ 2'), false],
    }
    for (const [description, [content, expected]] of Object.entries(cases)) {
      it(`expects ${description}`, () => {
        assert.deepStrictEqual(isRegularExpression(content), [expected])
      })
    }
  })
})

function step(expression: string): string {
  return `class A extends ScalaDsl with EN {\nGiven("${expression}") { () =>\n}\n}`
}
