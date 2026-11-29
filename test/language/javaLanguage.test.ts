import assert from 'node:assert'

import { RegularExpression } from '@cucumber/cucumber-expressions'

import { ExpressionBuilder } from '../../src/language/ExpressionBuilder.js'
import { stringLiteral } from '../../src/language/javaLanguage.js'
import type { Source, TreeSitterSyntaxNode } from '../../src/language/types.js'
import { WasmParserAdapter } from '../../src/WasmParserAdapter.js'

describe('javaLanguage', () => {
  it('should remove (?i) from regexp strings', () => {
    const node: TreeSitterSyntaxNode = {
      type: 'string_literal',
      text: '"(?i)(day|hour)s?"',
      startPosition: { row: 1, column: 19 },
      endPosition: { row: 1, column: 37 },
      children: [],
    }
    const result = stringLiteral(node)
    assert.deepStrictEqual(result, '(day|hour)s?')
  })

  describe('step definitions', () => {
    let expressionBuilder: ExpressionBuilder
    before(async () => {
      const parserAdapter = new WasmParserAdapter('dist')
      await parserAdapter.init()
      expressionBuilder = new ExpressionBuilder(parserAdapter)
    })

    function isRegularExpression(content: string): readonly boolean[] {
      const source: Source<'java'> = { languageName: 'java', content, uri: 'file:///Test.java' }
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
  return `class A {\n@Given("${expression}")\nvoid f() {}\n}`
}
