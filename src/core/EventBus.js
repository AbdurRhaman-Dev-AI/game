/**
 * EventBus.js — Application-wide event bus
 * Decoupled pub/sub for game systems, UI, and audio.
 */

class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
  }

  /**
   * Register a persistent listener for an event.
   * @param {string} event
   * @param {Function} fn
   * @returns {this} for chaining
   */
  on(event, fn) {
    if (!this._listeners.has(event)) {
      this._listeners.set(event, new Set());
    }
    this._listeners.get(event).add(fn);
    return this;
  }

  /**
   * Remove a listener.
   * @param {string} event
   * @param {Function} fn
   * @returns {this} for chaining
   */
  off(event, fn) {
    const set = this._listeners.get(event);
    if (set) {
      set.delete(fn);
      if (set.size === 0) this._listeners.delete(event);
    }
    return this;
  }

  /**
   * Emit an event, calling all registered listeners with provided args.
   * @param {string} event
   * @param {...*} args
   * @returns {this} for chaining
   */
  emit(event, ...args) {
    const set = this._listeners.get(event);
    if (set) {
      // Snapshot the set so listeners removed mid-emit are safe
      [...set].forEach(fn => {
        try {
          fn(...args);
        } catch (err) {
          console.error(`EventBus: unhandled error in listener for "${event}":`, err);
        }
      });
    }
    return this;
  }

  /**
   * Register a listener that fires only once, then auto-removes itself.
   * @param {string} event
   * @param {Function} fn
   * @returns {this} for chaining
   */
  once(event, fn) {
    const wrapper = (...args) => {
      this.off(event, wrapper);
      fn(...args);
    };
    return this.on(event, wrapper);
  }

  /**
   * Remove all listeners for a given event, or all listeners if no event given.
   * @param {string} [event]
   */
  clear(event) {
    if (event) {
      this._listeners.delete(event);
    } else {
      this._listeners.clear();
    }
  }
}

export default new EventBus();
