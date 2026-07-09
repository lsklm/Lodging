function serializeError(error) {
  if (!error) {
    return undefined
  }

  return {
    code: error.code,
    message: error.message,
    name: error.name,
    stack: process.env.NODE_ENV === 'production' ? undefined : error.stack,
  }
}

function serializeRequest(request) {
  if (!request) {
    return undefined
  }

  return {
    ip: request.ip,
    method: request.method,
    path: request.originalUrl || request.url,
    requestId: request.requestId,
  }
}

function writeLog(level, message, context = {}) {
  const entry = {
    ...context,
    error: serializeError(context.error),
    level,
    message,
    request: serializeRequest(context.request),
    time: new Date().toISOString(),
  }

  if (!entry.error) {
    delete entry.error
  }

  if (!entry.request) {
    delete entry.request
  }

  const line = JSON.stringify(entry)

  if (level === 'error') {
    console.error(line)
    return
  }

  if (level === 'warn') {
    console.warn(line)
    return
  }

  console.log(line)
}

export const logger = {
  error(message, context) {
    writeLog('error', message, context)
  },
  info(message, context) {
    writeLog('info', message, context)
  },
  warn(message, context) {
    writeLog('warn', message, context)
  },
}
