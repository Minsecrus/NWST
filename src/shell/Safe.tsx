import { Component, type ReactNode } from 'react'

/** 外壳里的一块出了错，只坏这一块，别的照常。有名字的留一个重新打开的按钮，图片退回成文字 */
export class Safe extends Component<{ children: ReactNode; label?: string; fallback?: ReactNode }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError() {
    return { bad: true }
  }
  render() {
    if (!this.state.bad) return this.props.children
    if (!this.props.label) return this.props.fallback ?? null
    return (
      <aside className="chat broken">
        <p>{this.props.label}没有响应。</p>
        <button className="go" onClick={() => this.setState({ bad: false })}>重新打开</button>
      </aside>
    )
  }
}
