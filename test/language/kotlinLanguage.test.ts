import assert from 'node:assert'

import { RegularExpression } from '@cucumber/cucumber-expressions'

import { ExpressionBuilder } from '../../src/language/ExpressionBuilder.js'
import { stringLiteral } from '../../src/language/kotlinLanguage.js'
import type { Source, TreeSitterSyntaxNode } from '../../src/language/types.js'
import { WasmParserAdapter } from '../../src/WasmParserAdapter.js'

function node(text: string): TreeSitterSyntaxNode {
  return {
    type: 'string_literal',
    text,
    startPosition: { row: 0, column: 0 },
    endPosition: { row: 0, column: text.length },
    children: [],
  }
}

describe('kotlinLanguage', () => {
  describe('stringLiteral', () => {
    const cases: Record<string, string> = {
      '"plain"': 'plain',
      '"cost is \\$5"': 'cost is $5',
      '"say \\"hi\\""': 'say "hi"',
      '"the bee\\\'s knees"': "the bee's knees",
      '"tab\\there"': 'tab\there',
      '"line\\nbreak"': 'line\nbreak',
      '"\\u0041BC"': 'ABC',
      '"back\\\\slash"': 'back\\slash',
      '"\\\\d+"': '\\d+',
      '"\\\\$"': '\\$',
      '"unknown \\q escape"': 'unknown \\q escape',
      '"""raw \\d \\\\ \\$"""': 'raw \\d \\\\ \\$',
      '"^it is (?i)ok$"': '^it is ok$',
      '"""^it is (?i)ok$"""': '^it is ok$',
    }
    for (const [input, expected] of Object.entries(cases)) {
      it(`reads ${input}`, () => {
        assert.strictEqual(stringLiteral(node(input)), expected)
      })
    }
  })

  describe('step definitions', () => {
    let expressionBuilder: ExpressionBuilder
    before(async () => {
      const parserAdapter = new WasmParserAdapter('dist')
      await parserAdapter.init()
      expressionBuilder = new ExpressionBuilder(parserAdapter)
    })

    function expressionsIn(content: string): readonly string[] {
      const source: Source<'kotlin'> = { languageName: 'kotlin', content, uri: 'file:///Test.kt' }
      const result = expressionBuilder.build([source], [])
      assert.deepStrictEqual(result.errors, [])
      return result.expressionLinks.map(({ expression }) => expression.source)
    }

    function expressionKindsIn(content: string): readonly boolean[] {
      const source: Source<'kotlin'> = { languageName: 'kotlin', content, uri: 'file:///Test.kt' }
      const result = expressionBuilder.build([source], [])
      assert.deepStrictEqual(result.errors, [])
      return result.expressionLinks.map(({ expression }) => expression instanceof RegularExpression)
    }

    const found: Record<string, [string, string[]]> = {
      'a ^-only anchor': ['class A {\n@Given("^starts with")\nfun f() {}\n}', ['^starts with']],
      'a $-only anchor': ['class A {\n@Given("ends with\\$")\nfun f() {}\n}', ['ends with$']],
      'a case-insensitive flag in a regexp': [
        'class A {\n@Given("^it is (?i)ok$")\nfun f() {}\n}',
        ['^it is ok$'],
      ],
      'a fully qualified annotation': [
        'class A {\n@io.cucumber.java.en.Given("qualified")\nfun f() {}\n}',
        ['qualified'],
      ],
      'stacked annotations': [
        'class A {\n@Given("one")\n@When("two")\nfun f() {}\n}',
        ['one', 'two'],
      ],
      'a top-level function': ['@Given("top level")\nfun f() {}', ['top level']],
      'a raw string': ['class A {\n@Given("""raw \\{ \\\\ """)\nfun f() {}\n}', ['raw \\{ \\\\ ']],
      'a value argument after another named argument': [
        'class A {\n@Given(value = "named last", timeout = 5)\nfun f() {}\n}',
        ['named last'],
      ],
    }
    for (const [description, [content, expected]] of Object.entries(found)) {
      it(`finds step definitions with ${description}`, () => {
        assert.deepStrictEqual(expressionsIn(content), expected)
      })
    }

    function parameterTypeNamesIn(content: string): readonly (string | undefined)[] {
      const source: Source<'kotlin'> = { languageName: 'kotlin', content, uri: 'file:///Test.kt' }
      const result = expressionBuilder.build([source], [])
      assert.deepStrictEqual(result.errors, [])
      return result.parameterTypeLinks.map(({ parameterType }) => parameterType.name)
    }

    const parameterTypes: Record<string, [string, string[]]> = {
      'the function name when only a value is given': [
        'class A {\n@ParameterType("a+")\nfun foo(s: String) = s\n}',
        ['foo'],
      ],
      'an explicit name after a positional value': [
        'class A {\n@ParameterType("a|b", name = "ab")\nfun foo(s: String) = s\n}',
        ['ab'],
      ],
      'the function name when a positional value is followed by other flags': [
        'class A {\n@ParameterType("a+", useForSnippets = true)\nfun foo(s: String) = s\n}',
        ['foo'],
      ],
      'an explicit name between a positional value and other flags': [
        'class A {\n@ParameterType("a+", useForSnippets = true, name = "ab")\nfun foo(s: String) = s\n}',
        ['ab'],
      ],
      'the function name when only a named value is given': [
        'class A {\n@ParameterType(value = "a|b")\nfun foo(s: String) = s\n}',
        ['foo'],
      ],
      'the function name when a named value is followed by other flags': [
        'class A {\n@ParameterType(value = "a+", useForSnippets = true)\nfun foo(s: String) = s\n}',
        ['foo'],
      ],
      'the function name when other flags come before a named value': [
        'class A {\n@ParameterType(useForSnippets = true, value = "a+")\nfun foo(s: String) = s\n}',
        ['foo'],
      ],
      'an explicit name with a value and a flag, in any order': [
        'class A {\n@ParameterType(value = "a+", useForSnippets = true, name = "ab")\nfun foo(s: String) = s\n}',
        ['ab'],
      ],
      'a trailing comment after the only argument': [
        'class A {\n@ParameterType("a+" // c\n)\nfun foo(s: String) = s\n}',
        ['foo'],
      ],
      'a raw string value': [
        'class A {\n@ParameterType("""[A-Z]\\w+""")\nfun shout(s: String) = s\n}',
        ['shout'],
      ],
      'a backticked function name without the backticks': [
        'class A {\n@ParameterType("a+")\nfun `my type`(s: String) = s\n}',
        ['my type'],
      ],
    }
    for (const [description, [content, expected]] of Object.entries(parameterTypes)) {
      it(`names a parameter type using ${description}`, () => {
        assert.deepStrictEqual(parameterTypeNamesIn(content), expected)
      })
    }

    const kinds: Record<string, [string, boolean]> = {
      'a ^-only anchor to be a regular expression': ['@Given("^starts with")\nfun f() {}', true],
      'a $-only anchor to be a regular expression': ['@Given("ends with\\$")\nfun f() {}', true],
      'a ^ in the middle to stay a cucumber expression': ['@Given("cost ^ 2")\nfun f() {}', false],
    }
    for (const [description, [content, expected]] of Object.entries(kinds)) {
      it(`expects ${description}`, () => {
        assert.deepStrictEqual(expressionKindsIn(content), [expected])
      })
    }

    const ignored: Record<string, string> = {
      'an unrelated annotation': 'class A {\n@Deprecated("not a step")\nfun f() {}\n}',
      'an annotation that only starts with a step keyword':
        'class A {\n@GivenX("not a step")\nfun f() {}\n}',
      'a step annotation on a class': '@Given("not a step")\nclass A {}',
      'a parameter type annotation on a class': '@ParameterType("a|b")\nclass A {}',
    }
    for (const [description, content] of Object.entries(ignored)) {
      it(`ignores ${description}`, () => {
        assert.deepStrictEqual(expressionsIn(content), [])
      })
    }
  })
})
