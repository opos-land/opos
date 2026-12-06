/**
 * A screen takes its look from the tokens of `src/styles.css` and the numeric scale
 * (docs/ARCHITECTURE.md, Frontends). This rule refuses, in the classes of a screen, what brings a
 * look of its own: an arbitrary value, a CSS variable's shorthand `-(…)` among them, a breakpoint
 * or a container size of its own, a variant that reads the dark theme however it is written, a
 * color of Tailwind's palette, and classes joined in a template literal, which go to cn() as
 * separate arguments.
 *
 * Classes are read where they are written: a class attribute or property, the arguments of cn(),
 * cva() and the like, an array joined into one string, and a constant one of those names. A
 * variant written as a selector, such as `has-[:checked]:` or `[&>svg]:`, picks an element and
 * stays allowed.
 *
 * What it cannot see: a constant of classes imported from another file, which the file defining
 * it is checked for only when it is itself a screen; classes written to `element.className`; and
 * classes passed to `element.classList`.
 */

/** The functions that join classes. */
const joiners = new Set(['cn', 'clsx', 'cx', 'twMerge', 'twJoin'])

/** An attribute or a property that holds classes, and one that holds them under names. */
const classKey = /^(class|className|[a-z]\w*ClassName)$/
const namedClassesKey = /^(classNames|[a-z]\w*ClassNames)$/

const palette = [
  'red',
  'orange',
  'amber',
  'yellow',
  'lime',
  'green',
  'emerald',
  'teal',
  'cyan',
  'sky',
  'blue',
  'indigo',
  'violet',
  'purple',
  'fuchsia',
  'pink',
  'rose',
  'slate',
  'gray',
  'zinc',
  'neutral',
  'stone',
  'mauve',
  'olive',
  'mist',
  'taupe',
].join('|')

/** A utility that paints a color of Tailwind's palette, white and black among them. */
const paletteColor = new RegExp(
  '^-?(bg|text|border(-[xytrblse])?|outline|ring|ring-offset|inset-ring|shadow|inset-shadow|' +
    'drop-shadow|divide|fill|stroke|decoration|caret|accent|placeholder|from|via|to)-' +
    `((${palette})-\\d{2,3}|white|black)(\\/[\\w.]+)?$`,
)

/** A breakpoint or a container size written as a value of its own. */
const ownBreakpoint = /^(@|@?(min|max)-)\[/

/**
 * A variant that reads the dark theme: `dark:` itself, `not-dark:`, and a selector or a media
 * query written out, such as `in-[.dark]:`, `[.dark_&]:` or `prefers-color-scheme:dark`.
 */
const darkVariant = /^(\w+-)?dark$|\.dark(?![A-Za-z0-9-])|color-scheme:\s*dark/

/** The variants of a class and its utility, split at the colons outside brackets. */
function partsOf(className) {
  const variants = []
  let depth = 0
  let start = 0
  for (const [index, char] of [...className].entries()) {
    if (char === '[' || char === '(') depth++
    else if (char === ']' || char === ')') depth--
    else if (char === ':' && depth <= 0) {
      variants.push(className.slice(start, index))
      start = index + 1
    }
  }
  return { variants, utility: className.slice(start).replace(/^!|!$/g, '') }
}

/** What is wrong with a class, as the id of its message, or null. */
function problemOf(className) {
  const { variants, utility } = partsOf(className)
  if (variants.some((variant) => ownBreakpoint.test(variant))) return 'arbitraryBreakpoint'
  if (variants.some((variant) => darkVariant.test(variant))) return 'dark'
  // A value in brackets, or a CSS variable's in parentheses: no utility of the theme holds either.
  if (/[[(]/.test(utility)) return 'arbitraryValue'
  if (paletteColor.test(utility)) return 'palette'
  return null
}

/** The name of a property's key, when the source spells it. */
function keyName(property) {
  const { key } = property
  if (key.type === 'Literal') return typeof key.value === 'string' ? key.value : null
  return !property.computed && key.type === 'Identifier' ? key.name : null
}

/** @type {import('eslint').Rule.RuleModule} */
export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        "Refuse a look of a screen's own: take it from the tokens and the numeric scale.",
    },
    schema: [],
    messages: {
      arbitraryValue:
        '`{{className}}` is an arbitrary value. Take the numeric scale or a fraction (gap-1.25, ' +
        'aspect-4/3), or a token of src/styles.css named by its role; a type size is named by its ' +
        'step on the scale (text-2md), so that cn() reads it as a size.',
      arbitraryBreakpoint:
        '`{{className}}` is a breakpoint or a container size of its own. Take a --breakpoint-* or ' +
        '--container-* token of src/styles.css (sm:, @sm:, or one added beside them).',
      dark:
        '`{{className}}` is a dark variant. Give the color a token set in :root and .dark of ' +
        'src/styles.css, or a utility there.',
      palette:
        "`{{className}}` is a color of Tailwind's palette. Take a color token of src/styles.css " +
        '(bg-card, text-primary), or add one named by its role.',
      templateLiteral:
        'Pass the classes to cn() as separate arguments, never joined in a template literal.',
    },
  },

  create(context) {
    const { sourceCode } = context
    const reported = new Set()

    /** Reports once, however often the same text is reached. */
    const report = (node, messageId, className) => {
      const key = `${node.range[0]}:${node.range[1]}:${messageId}:${className ?? ''}`
      if (reported.has(key)) return
      reported.add(key)
      context.report({ node, messageId, data: className === undefined ? {} : { className } })
    }

    const checkText = (node, text) => {
      for (const className of text.split(/\s+/)) {
        const problem = className ? problemOf(className) : null
        if (problem) report(node, problem, className)
      }
    }

    /** The value of the constant `identifier` names, or null for anything else. */
    const constantOf = (identifier) => {
      for (let scope = sourceCode.getScope(identifier); scope; scope = scope.upper) {
        const variable = scope.set.get(identifier.name)
        if (!variable) continue
        const [definition] = variable.defs
        const constant =
          variable.defs.length === 1 &&
          definition.type === 'Variable' &&
          definition.parent.kind === 'const' &&
          definition.node.id.type === 'Identifier'
        return constant ? definition.node.init : null
      }
      return null
    }

    /**
     * Checks the classes `node` holds. An object holds them in its keys among `classes`, as clsx
     * reads it, and in its values where they stand under `names`, as cva() variants and a constant
     * map of classes hold them.
     */
    const check = (node, mode, seen = new Set()) => {
      if (!node || seen.has(node)) return
      seen.add(node)
      const again = (inner, innerMode = mode) => check(inner, innerMode, seen)
      switch (node.type) {
        case 'Literal':
          if (typeof node.value === 'string') checkText(node, node.value)
          return
        case 'TemplateLiteral':
          if (node.expressions.length > 0) report(node, 'templateLiteral')
          for (const quasi of node.quasis) checkText(quasi, quasi.value.cooked ?? quasi.value.raw)
          for (const expression of node.expressions) again(expression, 'classes')
          return
        case 'Identifier':
          return again(constantOf(node))
        case 'MemberExpression':
          return again(node.object.type === 'Identifier' ? node.object : null, 'names')
        case 'TSAsExpression':
        case 'TSSatisfiesExpression':
        case 'TSNonNullExpression':
        case 'TSTypeAssertion':
          return again(node.expression)
        case 'AssignmentPattern':
          return again(node.right)
        case 'ConditionalExpression':
          again(node.consequent)
          return again(node.alternate)
        case 'LogicalExpression':
          if (node.operator !== '&&') again(node.left)
          return again(node.right)
        case 'BinaryExpression':
          if (node.operator === '+') {
            again(node.left)
            again(node.right)
          }
          return
        case 'ArrayExpression':
          for (const element of node.elements) again(element)
          return
        case 'ObjectExpression':
          for (const property of node.properties) {
            if (property.type !== 'Property') continue
            if (mode === 'names') again(property.value)
            else {
              const name = keyName(property)
              if (name !== null) checkText(property.key, name)
            }
          }
          return
        case 'CallExpression': {
          const { callee } = node
          if (callee.type === 'Identifier' && joiners.has(callee.name)) {
            for (const argument of node.arguments) again(argument, 'classes')
          } else if (
            // Classes in an array joined into one string, `[…].join(' ')`.
            callee.type === 'MemberExpression' &&
            !callee.computed &&
            callee.property.type === 'Identifier' &&
            callee.property.name === 'join'
          ) {
            again(callee.object, 'classes')
          }
          return
        }
        default:
          return
      }
    }

    return {
      JSXAttribute(node) {
        if (node.name.type !== 'JSXIdentifier' || !node.value) return
        const { name } = node.name
        const mode = classKey.test(name) ? 'classes' : namedClassesKey.test(name) ? 'names' : null
        if (!mode) return
        check(
          node.value.type === 'JSXExpressionContainer' ? node.value.expression : node.value,
          mode,
        )
      },
      CallExpression(node) {
        if (node.callee.type !== 'Identifier') return
        if (joiners.has(node.callee.name)) {
          for (const argument of node.arguments) check(argument, 'classes')
        } else if (node.callee.name === 'cva') {
          const [base, config] = node.arguments
          check(base, base?.type === 'ObjectExpression' ? 'names' : 'classes')
          check(config, 'names')
        }
      },
      Property(node) {
        const name = keyName(node)
        if (name === null) return
        // A default of a class prop, `{ className = '…' }`, is checked as its value is.
        if (classKey.test(name)) check(node.value, 'classes')
        else if (namedClassesKey.test(name)) check(node.value, 'names')
      },
    }
  },
}
