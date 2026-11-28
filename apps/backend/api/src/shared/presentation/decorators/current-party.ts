import { createParamDecorator, ExecutionContext } from '@nestjs/common';

/**
 * Extracts the current party id: the caller's own id for field roles,
 * or the resolved party from req.partyId for administrative lookups.
 */
export const CurrentParty = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const req = ctx.switchToHttp().getRequest();
    return req.partyId ?? req.user?.id;
  },
);
