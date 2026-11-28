import assert from 'node:assert'
import { CucumberExpressionGenerator, ParameterTypeRegistry } from '@cucumber/cucumber-expressions'
import { ExpressionBuilder } from '../../../src/language/ExpressionBuilder.js'
import { getLanguage } from '../../../src/language/languages.js'
import { type LanguageName, LanguageNames, type Source } from '../../../src/language/types.js'
import { stepDefinitionSnippet } from '../../../src/service/snippet/stepDefinitionSnippet.js'
import { WasmParserAdapter } from '../../../src/WasmParserAdapter.js'

describe('stepDefinitionSnippet', () => {
  let parserAdapter: WasmParserAdapter
  before(async () => {
    parserAdapter = new WasmParserAdapter('dist')
    await parserAdapter.init()
  })

  for (const languageName of Object.values(LanguageNames)) {
    // if (languageName !== 'c_sharp') continue
    it(`generates a snippet for ${languageName}`, () => {
      const registry = new ParameterTypeRegistry()
      const generator = new CucumberExpressionGenerator(() => registry.parameterTypes)
      const generatedExpressions = generator.generateExpressions('11 is not 22')
      const language = getLanguage(languageName)
      const snippet = stepDefinitionSnippet(
        'When ',
        generatedExpressions,
        language.defaultSnippetTemplate,
        language.snippetParameters
      )

      const expressionBuilder = new ExpressionBuilder(parserAdapter)
      const source: Source<LanguageName> = {
        uri: 'file:///tmp/test.x',
        languageName,
        content: snippet,
      }
      const result = expressionBuilder.build([source], [])
      if (languageName === 'kotlin') {
        assert.strictEqual(result.expressionLinks.length, 1, 'snippet should parse as one step')
      }
      if (result.expressionLinks.length === 1) {
        assert.strictEqual(result.expressionLinks[0].expression.source, '{int} is not {int}')
      }
      console.log(`### Manually verify that this is valid ${languageName}:`)
      console.log(snippet)
    })
  }

  describe('Kotlin snippets', () => {
    const inputs = [
      'I have $money',
      'I have 5" nails',
      "it's here",
      'call (me) {maybe} a/b',
      'tab\there',
    ]
    for (const input of inputs) {
      it(`round-trips ${JSON.stringify(input)}`, () => {
        const registry = new ParameterTypeRegistry()
        const generator = new CucumberExpressionGenerator(() => registry.parameterTypes)
        const generated = generator.generateExpressions(input)
        const language = getLanguage('kotlin')
        const snippet = stepDefinitionSnippet(
          'Given ',
          generated,
          language.defaultSnippetTemplate,
          language.snippetParameters
        )
        const result = new ExpressionBuilder(parserAdapter).build(
          [{ uri: 'file:///tmp/test.kt', languageName: 'kotlin', content: snippet }],
          []
        )
        assert.strictEqual(result.expressionLinks.length, 1, snippet)
        assert.strictEqual(
          result.expressionLinks[0].expression.source,
          generated[0].source,
          snippet
        )
      })
    }

    it('escapes dollar signs so they are not string templates', () => {
      const registry = new ParameterTypeRegistry()
      const generator = new CucumberExpressionGenerator(() => registry.parameterTypes)
      const language = getLanguage('kotlin')
      const snippet = stepDefinitionSnippet(
        'Given ',
        generator.generateExpressions('I have $money'),
        language.defaultSnippetTemplate,
        language.snippetParameters
      )
      assert.match(snippet, /@Given\("I have \\\$money"\)/)
    })
  })
})
