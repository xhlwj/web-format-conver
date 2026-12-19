/// <reference lib="webworker" />

import type {
  OfficeTableWorkerRequest,
  OfficeTableWorkerResponse,
} from '../types/office'
import { getRawErrorMessage } from '../utils/error'
import { convertTableBuffer } from '../utils/officeTable'

const workerScope = self as unknown as DedicatedWorkerGlobalScope

function post(message: OfficeTableWorkerResponse, transfer: Transferable[] = []): void {
  workerScope.postMessage(message, transfer)
}

workerScope.onmessage = (event: MessageEvent<OfficeTableWorkerRequest>) => {
  const { data, sourceName, sourceFormat, target } = event.data
  try {
    post({ type: 'progress', progress: 14 })
    const result = convertTableBuffer(data, sourceName, sourceFormat, target)
    post({ type: 'progress', progress: 86 })
    post(
      {
        type: 'result',
        data: result.data,
        outputName: result.outputName,
        mime: result.mime,
        note: result.note,
        icon: result.icon,
      },
      [result.data],
    )
  } catch (error) {
    post({
      type: 'error',
      message: getRawErrorMessage(error) || '表格转换失败，请重试',
    })
  }
}