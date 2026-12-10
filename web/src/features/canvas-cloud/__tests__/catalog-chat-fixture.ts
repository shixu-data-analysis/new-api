// The WhatsToken chat Channel copied from pixmiao-catalog (TEXT-IMAGE-INPUT-001, Profile and contract 1.0.4), so these
// tests run where only this repository is mounted.
export const chatProfile: Record<string, unknown> = {
  schemaVersion: 1,
  templateLanguageVersion: 1,
  id: 'whatstoken.chat',
  version: '1.0.4',
  kind: 'chat.generate',
  displayName: 'WhatsToken Chat',
  description:
    'WhatsToken（OpenAI 兼容网关）/v1/chat/completions 流式文字接口；单条用户消息，输出上限按 max_tokens 发送，流末尾返回 usage',
  api: 'whatstoken-chat@1.0.4',
  workflow: 'sync',
  securityScheme: 'bearerAuth',
  operations: {
    submit: 'createWhatstokenChatCompletion',
  },
  advanced: {
    request: {
      body: {
        model: {
          $ref: 'model.upstreamId',
        },
        messages: [
          {
            role: 'user',
            content: {
              $if: {
                $call: 'join',
                args: [
                  {
                    $map: {
                      from: {
                        $ref: 'media.images',
                      },
                      as: 'image',
                      template: {
                        $ref: 'image.url',
                      },
                    },
                  },
                ],
              },
              // eslint-disable-next-line unicorn/no-thenable
              then: {
                $call: 'concat',
                args: [
                  [
                    {
                      type: 'text',
                      text: {
                        $ref: 'request.prompt',
                      },
                    },
                  ],
                  {
                    $map: {
                      from: {
                        $ref: 'media.images',
                      },
                      as: 'item',
                      template: {
                        type: 'image_url',
                        image_url: {
                          url: {
                            $ref: 'item.url',
                          },
                        },
                      },
                    },
                  },
                ],
              },
              else: {
                $ref: 'request.prompt',
              },
            },
          },
        ],
        stream: true,
        stream_options: {
          include_usage: true,
        },
        max_tokens: {
          $ref: 'request.maxTokens',
        },
      },
      promptReferenceFormat: {
        image: '参考图片{n}',
        video: '参考视频{n}',
        audio: '参考音频{n}',
      },
    },
    response: {
      streaming: true,
      usageProtocol: 'OPENAI_CHAT',
      outputPaths: ['outputs[]'],
      errorPaths: ['error.message'],
    },
    media: {
      image: {
        delivery: 'public-url',
      },
    },
  },
}

export const chatContract: Record<string, unknown> = {
  openapi: '3.1.0',
  info: {
    title: 'WhatsToken Chat API',
    version: '1.0.4',
  },
  security: [
    {
      bearerAuth: [],
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
      },
    },
    schemas: {
      ChatMessage: {
        type: 'object',
        required: ['role', 'content'],
        properties: {
          role: {
            type: 'string',
            enum: ['user'],
          },
          content: {
            oneOf: [
              {
                type: 'string',
              },
              {
                type: 'array',
                items: {
                  $ref: '#/components/schemas/ChatContentPart',
                },
              },
            ],
          },
        },
        additionalProperties: false,
      },
      ChatRequest: {
        type: 'object',
        required: [
          'model',
          'messages',
          'stream',
          'stream_options',
          'max_tokens',
        ],
        properties: {
          model: {
            type: 'string',
          },
          messages: {
            type: 'array',
            minItems: 1,
            maxItems: 1,
            items: {
              $ref: '#/components/schemas/ChatMessage',
            },
          },
          stream: {
            type: 'boolean',
            enum: [true],
          },
          stream_options: {
            type: 'object',
            required: ['include_usage'],
            properties: {
              include_usage: {
                type: 'boolean',
                enum: [true],
              },
            },
            additionalProperties: false,
          },
          max_tokens: {
            type: 'integer',
            minimum: 1,
          },
        },
        additionalProperties: false,
      },
      ChatCompletionChunk: {
        type: 'object',
        properties: {
          choices: {
            type: 'array',
          },
          usage: {
            type: ['object', 'null'],
          },
        },
      },
      ChatContentPart: {
        oneOf: [
          {
            $ref: '#/components/schemas/ChatTextPart',
          },
          {
            $ref: '#/components/schemas/ChatImagePart',
          },
        ],
      },
      ChatTextPart: {
        type: 'object',
        required: ['type', 'text'],
        properties: {
          type: {
            type: 'string',
            enum: ['text'],
          },
          text: {
            type: 'string',
          },
        },
        additionalProperties: false,
      },
      ChatImagePart: {
        type: 'object',
        required: ['type', 'image_url'],
        properties: {
          type: {
            type: 'string',
            enum: ['image_url'],
          },
          image_url: {
            type: 'object',
            required: ['url'],
            properties: {
              url: {
                type: 'string',
                format: 'uri',
              },
            },
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
    },
  },
  paths: {
    '/v1/chat/completions': {
      post: {
        operationId: 'createWhatstokenChatCompletion',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                $ref: '#/components/schemas/ChatRequest',
              },
            },
          },
        },
        responses: {
          '200': {
            description: 'Streamed chat completion',
            content: {
              'text/event-stream': {
                schema: {
                  $ref: '#/components/schemas/ChatCompletionChunk',
                },
              },
            },
          },
        },
      },
    },
  },
}
