export const string = description => ({ type: 'string', minLength: 1, description })
export const integer = (maximum, description) => ({ type: 'integer', minimum: 1, maximum, description })
export const choice = values => ({ type: 'string', enum: values })
export const object = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false })
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// Validate the JSON Schema subset used by the MCP tools and their direct callers.
export function accepts(schema, value) {
  if (schema.enum) return schema.enum.includes(value)
  switch (schema.type) {
    case 'object':
      return isObject(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
        && schema.required.every(key => Object.hasOwn(value, key))
        && Object.keys(value).every(key => Object.hasOwn(schema.properties, key) && accepts(schema.properties[key], value[key]))
    case 'integer': return Number.isInteger(value) && value >= schema.minimum && value <= schema.maximum
    case 'array': {
      if (!Array.isArray(value) || value.length < schema.minItems) return false
      const seen = schema.uniqueItems && new Set()
      for (const item of value) {
        if (!accepts(schema.items, item)) return false
        if (!seen) continue
        // Compare flat records such as viewports in schema order, independent of key order.
        const key = isObject(item) ? JSON.stringify(item, Object.keys(schema.items.properties)) : item
        if (seen.has(key)) return false
        seen.add(key)
      }
      return true
    }
    case 'string': return typeof value === 'string' && value.trim().length >= schema.minLength
      && (!schema.pattern || new RegExp(schema.pattern).test(value))
    default: return typeof value === schema.type
  }
}
