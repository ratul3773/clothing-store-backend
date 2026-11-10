import catchAsync from "../../../utils/catchAsync";
import pick from "../../../utils/pick";
import sendResponse from "../../../utils/sendResponse";
import { CustomerService } from "./customer.service";
import type { CustomerQuery } from "./customer.validation";

export const list = catchAsync(async (req, res) => {
  const validated = req.validatedQuery as CustomerQuery;
  const query = {
    ...pick(validated, [
      "q",
      "from",
      "to",
      "minSpend",
      "maxSpend",
      "minOrders",
      "maxOrders",
      "page",
      "limit",
    ]),
    sort: validated.sort,
  };
  const result = await CustomerService.list(query);
  res.setHeader("Cache-Control", "no-store");
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Customers retrieved",
    ...result,
  });
});
