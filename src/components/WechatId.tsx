import { useEffect, useState } from 'react'
import { Check, Copy } from '@phosphor-icons/react'

import { useI18n } from '~/i18n'
import { AUTHOR_WECHAT_ID } from '~/lib/contact'

import './WechatId.css'

/** The author's WeChat ID. Tapping copies it, because WeChat has no public profile link. */
export function WechatId() {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2400)
    return () => window.clearTimeout(timer)
  }, [copied])

  return (
    <button
      type="button"
      className="wechat-id"
      title={t('contact.copyWechat')}
      onClick={() => { void navigator.clipboard?.writeText(AUTHOR_WECHAT_ID).then(() => setCopied(true), () => undefined) }}
    >
      <span>{t('contact.wechat')} <b translate="no">{AUTHOR_WECHAT_ID}</b></span>
      {copied ? <Check aria-hidden="true" weight="bold" /> : <Copy aria-hidden="true" />}
      <span className="wechat-id-status" role="status">{copied ? t('contact.copied') : ''}</span>
    </button>
  )
}
