export interface MessagePayload {
  attachmentToken?: string
  text?: string
  imageUrl?: string
  imagePublicId?: string
  stickerUrl?: string
  voiceUrl?: string
  voiceDuration?: number
  voiceSize?: number
  cloudinaryPublicId?: string
  replyTo?: string | null
}

export interface Message extends Omit<MessagePayload, 'attachmentToken'> {
  id: string
  createdAt: string
}
