import { Prisma, PrismaClient } from "@prisma/client";

export class OperationInProgressError extends Error {
  statusCode = 409;

  constructor(operationId: string) {
    super(`Operation is already running: ${operationId}`);
    this.name = "OperationInProgressError";
  }
}

export type OperationResult<T> = {
  operationId: string;
  status: "SUCCEEDED";
  result: T;
};

type OperationInput = {
  actorId?: string;
  projectId?: string;
  tenantId: string;
  operationType: string;
  idempotencyKey: string;
};

export async function runIdempotentOperation<T>(
  prisma: PrismaClient,
  input: OperationInput,
  handler: (operationId: string) => Promise<T>,
): Promise<OperationResult<T>> {
  let operation;
  try {
    operation = await prisma.asyncOperation.create({
      data: {
        actorId: input.actorId,
        projectId: input.projectId,
        tenantId: input.tenantId,
        operationType: input.operationType,
        idempotencyKey: input.idempotencyKey,
        status: "RUNNING",
        startedAt: new Date(),
      },
    });
  } catch (error) {
    if (
      !(error instanceof Prisma.PrismaClientKnownRequestError) ||
      error.code !== "P2002"
    ) {
      throw error;
    }
    operation = await prisma.asyncOperation.findUniqueOrThrow({
      where: {
        tenantId_operationType_idempotencyKey: {
          tenantId: input.tenantId,
          operationType: input.operationType,
          idempotencyKey: input.idempotencyKey,
        },
      },
    });
    if (operation.status === "SUCCEEDED" && operation.resultReference) {
      return {
        operationId: operation.id,
        status: "SUCCEEDED",
        result: JSON.parse(operation.resultReference) as T,
      };
    }
    throw new OperationInProgressError(operation.id);
  }

  try {
    const result = await handler(operation.id);
    await prisma.asyncOperation.update({
      where: { id: operation.id },
      data: {
        status: "SUCCEEDED",
        resultReference: JSON.stringify(result),
        completedAt: new Date(),
      },
    });
    return { operationId: operation.id, status: "SUCCEEDED", result };
  } catch (error) {
    await prisma.asyncOperation.update({
      where: { id: operation.id },
      data: {
        status: "FAILED",
        errorMessage: error instanceof Error ? error.message : String(error),
        completedAt: new Date(),
      },
    });
    throw error;
  }
}

export async function getOperation(prisma: PrismaClient, id: string) {
  return prisma.asyncOperation.findUnique({
    where: { id },
    select: {
      id: true,
      tenantId: true,
      operationType: true,
      status: true,
      errorMessage: true,
      startedAt: true,
      completedAt: true,
      createdAt: true,
    },
  });
}
