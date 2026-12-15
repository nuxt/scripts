import type { Node } from '@oxc-project/types'
import { parseAndWalk } from 'oxc-walker'
import { createUnplugin } from 'unplugin'
import { isVue } from './util.ts'

const VUE_RE = /\.vue(?:\?|$)/
// `$script` is only reachable through a `useScript` call, so the bundler can skip
// every other module before the hook runs.
const USE_SCRIPT_CODE_MARKER = 'useScript'

export function NuxtScriptsCheckScripts() {
  return createUnplugin(() => {
    return {
      name: 'nuxt-scripts:check-scripts',
      transform: {
        filter: {
          id: VUE_RE,
          code: USE_SCRIPT_CODE_MARKER,
        },
        handler(code, id) {
          if (!isVue(id, {
            type: ['script'],
          })) {
            return
          }

          let nameNode: Node | undefined
          let errorNode: Node | undefined
          parseAndWalk(code, id, (_node) => {
            if (_node.type === 'VariableDeclaration' && (_node as any).declarations?.[0]?.id?.type === 'ObjectPattern') {
              const objPattern = (_node as any).declarations[0]?.id
              for (const property of objPattern.properties) {
                if (property.type === 'Property' && property.key.type === 'Identifier' && property.key.name === '$script' && property.value.type === 'Identifier') {
                  nameNode = _node
                }
              }
            }
            if (nameNode) {
              let sequence: any = _node.type === 'SequenceExpression'
                ? _node
                : null
              let assignmentExpression: any
              if (_node.type === 'VariableDeclaration') {
                if ((_node as any).declarations[0]?.init?.type === 'SequenceExpression') {
                  sequence = (_node as any).declarations[0]?.init
                  assignmentExpression = (_node as any).declarations[0]?.init?.expressions?.[0]
                }
              }
              if (sequence && !assignmentExpression) {
                assignmentExpression = (sequence.expressions[0]?.type === 'AssignmentExpression'
                  ? sequence.expressions[0]
                  : null)
              }
              if (assignmentExpression) {
              // check right call expression is calling $script
                const right = assignmentExpression?.right
                if (right.callee?.name === '_withAsyncContext') {
                  if (right.arguments[0]?.body?.name === '$script'
                    || right.arguments[0]?.body?.callee?.object?.name === '$script') {
                    errorNode = nameNode
                  }
                }
              }
            }
          })
          if (errorNode) {
            return this.error(new Error('You can\'t use a top-level await on $script as it will never resolve.'))
          }
        },
      },
    }
  })
}
