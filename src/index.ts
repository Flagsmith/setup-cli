import * as core from '@actions/core'

import { run } from './main.js'
import { sendTelemetry } from './self.js'

// The post step runs this same bundle; the main step's state says which it is.
const isPost = core.getState('isPost') === 'true'
core.saveState('isPost', 'true')

;(isPost ? sendTelemetry() : run()).catch((error: unknown) => {
  core.setFailed(error instanceof Error ? error.message : String(error))
})
