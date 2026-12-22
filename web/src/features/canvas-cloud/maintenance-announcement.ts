/* Copyright (C) 2023-2026 QuantumNous; licensed under GNU AGPL v3 or later. */
import { BEIJING_TIME_ZONE } from './agent-earnings-format'

export function maintenanceAnnouncement(start: Date, end: Date) {
  const day = (value: Date) =>
    value
      .toLocaleDateString('zh-CN', {
        timeZone: BEIJING_TIME_ZONE,
        month: 'long',
        day: 'numeric',
        weekday: 'short',
      })
      .replace(/\s*(周.)$/, '（$1）')
  const time = (value: Date) =>
    value.toLocaleTimeString('zh-CN', {
      timeZone: BEIJING_TIME_ZONE,
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    })
  const range =
    day(start) === day(end)
      ? `${day(start)} ${time(start)}–${time(end)}`
      : `${day(start)} ${time(start)} 至 ${day(end)} ${time(end)}`
  const total = Math.round((end.getTime() - start.getTime()) / 60000)
  const duration = [
    total >= 60 && `${Math.floor(total / 60)} 小时`,
    total % 60 && `${total % 60} 分钟`,
  ]
    .filter(Boolean)
    .join(' ')
  return {
    title: `${day(start)} 系统维护公告`,
    intro: `为提升服务稳定性，我们将于 ${range}（北京时间）进行系统维护，预计持续 ${duration}。`,
    body: `维护期间
· 请保持登录。登录、兑换充值码、上传素材和助手对话将暂停使用。
· 暂时无法提交新的生成任务。若提示“服务短暂维护中”，本次提交不会扣除积分。
· 客户端会显示“系统维护中”。您仍可编辑自由画布、下载本地素材。

维护前已提交的任务
· 无需重新提交。维护期间，节点可能显示“云端状态查询中”。维护结束后，任务会自动继续，结果会同步到画布。
· 积分按原规则处理，成功的结果正常结算，失败的结果自动退回积分。
· 关闭客户端不影响云端任务。下次打开时，结果会自动同步。

维护结束 30 分钟后，如果节点仍显示“查询中”，请通过客服消息联系我们，并提供任务编号。

给您带来不便，敬请谅解。`,
  }
}

export function shiftedPublication(
  publishedAt: string,
  oldStart: string,
  newStart: string
) {
  return Date.parse(publishedAt) + Date.parse(newStart) - Date.parse(oldStart)
}
