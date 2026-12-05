export const timemoreGatt = { service: 0xfff0, notify: 0xfff1, write: 0xfff2, information: 0x180a }
export const timemoreInformation = { model: 0x2a24, firmware: 0x2a26, manufacturer: 0x2a29 }

export function isSupportedTimemoreModel(model: unknown) {
  return model === 'TES017' || model === 'TES016'
}
